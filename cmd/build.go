package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/gomarkdown/markdown"
	"github.com/gomarkdown/markdown/ast"
	"github.com/gomarkdown/markdown/html"
	"github.com/gomarkdown/markdown/parser"
	"github.com/gorilla/feeds"
	"github.com/h2non/bimg"
	"github.com/hashicorp/go-multierror"
)

type Cache struct {
	Version string       `json:"version"`
	Posts   []CachedPost `json:"posts"`
}

func ReadPosts() ([]Post, error) {
	var posts []Post

	postsPath, _ := filepath.Abs("../posts")
	items, err := os.ReadDir(postsPath)
	if err != nil {
		return nil, fmt.Errorf("error reading posts directory")
	}

	for _, item := range items {
		if item.IsDir() {
			post := Post{
				SrcPath: fmt.Sprintf("../posts/%s", item.Name()),
			}

			subItems, err := os.ReadDir(post.SrcPath)

			if err != nil {
				return nil, fmt.Errorf("error reading post directory: %v", item)
			}

			for _, subItem := range subItems {
				if subItem.Name() == "config.json" {
					filePath := fmt.Sprintf("%s/config.json", post.SrcPath)
					contents, err := os.ReadFile(filePath)
					if err != nil {
						return nil, fmt.Errorf("error reading config file: %s", filePath)
					}

					if err = json.Unmarshal([]byte(contents), &post.Config); err != nil {
						return nil, fmt.Errorf("error unmarshalling JSON (%s): %+v", filePath, err)
					}
				}
			}

			posts = append(posts, post)
		}
	}

	return posts, nil
}

func BuildSite(site *Site, nuke bool, buildDraftPosts bool) error {
	if nuke {
		truncatePublicDir()
	}

	posts, readErr := ReadPosts()

	if readErr != nil {
		return readErr
	}

	site.Posts = posts

	var buildErr error

	// parse jam file & add to site config
	if err := ReadJam(site); err != nil {
		buildErr = multierror.Append(buildErr, err)
	}

	if err := BuildPosts(site, nuke, buildDraftPosts); err != nil {
		buildErr = multierror.Append(buildErr, err)
	}

	if err := BuildHomePage(*site); err != nil {
		buildErr = multierror.Append(buildErr, err)
	}

	if err := BuildNotFoundPage(*site); err != nil {
		buildErr = multierror.Append(buildErr, err)
	}

	var wg sync.WaitGroup
	wg.Add(4)

	go func() {
		defer wg.Done()
		if err := BuildArchivePage(*site); err != nil {
			buildErr = multierror.Append(buildErr, err)
		}
	}()

	go func() {
		defer wg.Done()
		if err := BuildFeedPage(*site); err != nil {
			buildErr = multierror.Append(buildErr, err)
		}
	}()

	go func() {
		defer wg.Done()
		if err := BuildRSSFeed(*site); err != nil {
			buildErr = multierror.Append(buildErr, err)
		}
	}()

	go func() {
		defer wg.Done()
		if err := BuildBooksPage(*site); err != nil {
			buildErr = multierror.Append(buildErr, err)
		}
	}()

	wg.Wait()

	if buildErr != nil {
		return buildErr
	}

	fmt.Println("build finished")

	return nil
}

func BuildPosts(site *Site, nuke bool, buildDraft bool) error {
	buildCache, _ := BuildCache()

	for key, post := range site.Posts {
		checksumErr := post.MakeChecksum()
		if checksumErr != nil {
			return fmt.Errorf("there was a problem with making the checksum for post '%s': %s", post.Config.Title, checksumErr.Error())
		}

		if post.Config.Draft && !buildDraft {
			continue
		}

		var newDir string
		if post.Config.Category == "photo" || post.Config.Category == "video" {
			newDir = fmt.Sprintf("../docs/feed/%s", post.Config.Slug)
		} else {
			newDir = fmt.Sprintf("../docs/%s", post.Config.Slug)
		}

		err := os.MkdirAll(newDir, os.ModePerm)
		if err != nil {
			return fmt.Errorf("there was a problem with making the post directory '%s': %s", post.Config.Title, err.Error())
		}

		post.RenderPath = newDir

		newFilePath := fmt.Sprintf("%s/index.html", newDir)
		fp, err := os.OpenFile(newFilePath, os.O_RDWR|os.O_CREATE|os.O_TRUNC, 0755)
		if err != nil {
			return fmt.Errorf("there was a problem opening the post index.html '%s': %s", post.Config.Title, err.Error())
		}

		var imageMap map[string]string
		imageMap, err = ResizeImages(&post, buildCache, nuke)
		if err != nil {
			return fmt.Errorf("there was a problem resizing the post images '%s': %s", post.Config.Title, err.Error())
		}

		var renderError error
		switch post.Config.Category {
		case "photo":
			renderError = RenderPhoto(&post, site)
		case "video":
			renderError = RenderVideo(&post, site, buildCache, nuke)
		case "blog":
			renderError = RenderPost(&post, site, imageMap)
		}

		if renderError != nil {
			return fmt.Errorf("there was a problem rendering the %s '%s': %s", post.Config.Category, post.Config.Title, renderError.Error())
		}

		fp.WriteString(post.RenderedContent)

		if err := fp.Close(); err != nil {
			return err
		}

		site.Posts[key] = post
	}

	CachePosts(site)

	return nil
}

func BuildHomePage(site Site) error {
	site.Config.CurrentPage = "Home"

	currentBook, err := GetCurrentHardcoverBook(context.Background())
	if err != nil {
		return err
	}
	site.CurrentBook = currentBook

	return BuildFromTemplate("./templates/home.html", PageData{Site: site}, "../docs/index.html")
}

// github pages serves 404.html from the root of the site for any missing page
func BuildNotFoundPage(site Site) error {
	site.Config.CurrentPage = "Not Found"

	return BuildFromTemplate("./templates/404.html", PageData{Site: site}, "../docs/404.html")
}

func BuildArchivePage(site Site) error {
	site.Config.CurrentPage = "Essays"

	return BuildFromTemplate("./templates/archive.html", PageData{Site: site}, "../docs/essays/index.html")
}

func BuildBooksPage(site Site) error {
	site.Config.CurrentPage = "Reading"

	currentBooks, err := GetCurrentHardcoverBooks(context.Background())
	if err != nil {
		return err
	}

	year := time.Now().Year()
	books, err := GetHardcoverBooksRead(context.Background(), year)
	if err != nil {
		return err
	}

	site.CurrentBooks = currentBooks
	site.Books = books
	site.BooksYear = year

	return BuildFromTemplate("./templates/books.html", PageData{Site: site}, "../docs/reading/index.html")
}

func BuildFeedPage(site Site) error {
	site.Config.CurrentPage = "timstagram"

	return BuildFromTemplate("./templates/feed/feed.html", PageData{Site: site}, "../docs/feed/index.html")
}

func RenderPost(post *Post, site *Site, imageMap map[string]string) error {
	postPath := fmt.Sprintf("%s/post.md", post.SrcPath)
	contents, pathErr := os.ReadFile(postPath)

	if pathErr != nil {
		return fmt.Errorf("error reading file: %s", postPath)
	}

	htmlFlags := html.CommonFlags | html.HrefTargetBlank
	extensions := parser.Footnotes | parser.AutoHeadingIDs
	parser := parser.NewWithExtensions(extensions)
	opts := html.RendererOptions{Flags: htmlFlags, RenderNodeHook: figureHook}
	renderer := html.NewRenderer(opts)

	doc := markdown.Parse(contents, parser)
	postContent := string(markdown.Render(doc, renderer))
	postContent = addHeadingAnchors(postContent)
	cleanHTML, err := replaceImagePaths(postContent, imageMap)
	if err != nil {
		return err
	}
	post.Content = addInitial(post, cleanHTML)
	post.ContentPreview = renderPreview(doc, htmlFlags)

	content, err := RenderTemplate("./templates/post.html", PageData{
		Post: *post,
		Site: *site,
	})
	if err != nil {
		return err
	}

	post.RenderedContent = content
	return nil
}

func RenderPhoto(post *Post, site *Site) error {
	postPath := fmt.Sprintf("%s/post.md", post.SrcPath)
	contents, pathErr := os.ReadFile(postPath)

	if pathErr != nil {
		return fmt.Errorf("error reading file: %s", postPath)
	}

	post.Content = string(markdown.ToHTML(contents, nil, nil))
	post.ContentPreview = ""

	content, err := RenderTemplate("./templates/feed/photo.html", PageData{
		Post: *post,
		Site: *site,
	})
	if err != nil {
		return err
	}

	post.RenderedContent = content
	return nil
}

func RenderVideo(post *Post, site *Site, cache Cache, nuke bool) error {
	if post.HasChanged(cache.Posts) || nuke {
		_, err := CompressVideo(post)
		if err != nil {
			return err
		}
	}

	postPath := fmt.Sprintf("%s/post.md", post.SrcPath)
	contents, pathErr := os.ReadFile(postPath)

	if pathErr != nil {
		return fmt.Errorf("error reading file: %s", postPath)
	}

	post.Content = string(markdown.ToHTML(contents, nil, nil))
	post.ContentPreview = ""
	post.Video = fmt.Sprintf("/feed/%s/resized.mp4", post.Config.Slug)

	content, err := RenderTemplate("./templates/feed/video.html", PageData{
		Post: *post,
		Site: *site,
	})
	if err != nil {
		return err
	}

	post.RenderedContent = content
	return nil
}

func ResizeImages(post *Post, cache Cache, nuke bool) (map[string]string, error) {
	files, err := os.ReadDir(post.SrcPath)
	if err != nil {
		return map[string]string{}, err
	}

	var newImagePaths []string
	var count int = 0
	imageMap := make(map[string]string, 0)

	for _, file := range files {
		filename := file.Name()
		ext := filepath.Ext(filename) // returns the "."
		if Contains(allowedImageExtensions, ext) {
			count++

			if post.HasChanged(cache.Posts) || nuke {
				imagePath := fmt.Sprintf("%s/%s", post.SrcPath, file.Name())
				buffer, err := bimg.Read(imagePath)
				if err != nil {
					return map[string]string{}, err
				}

				newImage := bimg.NewImage(buffer)
				imageSize, _ := newImage.Size()

				dimensions := getDimensions(imageSize)
				resizedImage, err := newImage.Resize(dimensions[0], dimensions[1])
				if err != nil {
					return map[string]string{}, err
				}

				newImagePath := fmt.Sprintf("%s/%d.jpg", post.RenderPath, count)
				bimg.Write(newImagePath, resizedImage)
			}

			var newSrcPath string
			if post.Config.Category == "photo" {
				newSrcPath = fmt.Sprintf("/feed/%s/%d.jpg", post.Config.Slug, count)
			} else {
				newSrcPath = fmt.Sprintf("/%s/%d.jpg", post.Config.Slug, count)
			}
			newImagePaths = append(newImagePaths, newSrcPath)

			imageMapKey := fmt.Sprintf("./%s", filename)
			imageMap[imageMapKey] = newSrcPath
		}
	}

	post.Images = newImagePaths
	return imageMap, nil
}

func BuildRSSFeed(site Site) error {
	now := time.Now()
	feed := &feeds.Feed{
		Title:       site.Config.Title,
		Link:        &feeds.Link{Href: "https://notoriousbfg.com"},
		Description: site.Config.Description,
		Author:      &feeds.Author{Name: "Tim White"},
		Created:     now,
	}
	var feedItems []*feeds.Item
	for _, post := range site.PublishedBlogPosts() {
		feedItems = append(feedItems, &feeds.Item{
			Title:       post.Config.Title,
			Link:        &feeds.Link{Href: fmt.Sprintf("http://notoriousbfg.com/%s", post.Config.Slug)},
			Description: post.Config.Description,
			Author:      &feeds.Author{Name: "Tim White"},
			Created:     post.Config.Published,
		})
	}
	feed.Items = feedItems
	rss, err := feed.ToRss()
	if err != nil {
		return err
	}

	newFilePath := "../docs/rss.xml"
	fp, err := os.OpenFile(newFilePath, os.O_RDWR|os.O_CREATE|os.O_TRUNC, 0755)
	if err != nil {
		return err
	}

	fp.WriteString(rss)

	if err := fp.Close(); err != nil {
		return err
	}

	return nil
}

func ReadJam(site *Site) error {
	jsonFile, err := os.OpenFile("../jam.json", os.O_RDWR, 0755)
	if err != nil {
		return err
	}
	defer jsonFile.Close()
	bytes, err := io.ReadAll(jsonFile)
	if err != nil {
		return err
	}
	var track Track
	if err := json.Unmarshal(bytes, &track); err != nil {
		return err
	}
	site.Config.Player = track
	return nil
}

func CompressVideo(post *Post) (string, error) {
	// output := fmt.Sprintf("%s/resized.mp4", post.RenderPath)
	// err := ffmpeg.Input(fmt.Sprintf("%s/video.mp4", post.SrcPath)).
	// 	Output(output, ffmpeg.KwArgs{"vf": "scale=w=480:h=848"}).
	// 	OverWriteOutput().
	// 	Run()
	// if err != nil {
	// 	return "", err
	// }

	output := fmt.Sprintf("%s/resized.mp4", post.RenderPath)
	err := copyFile(fmt.Sprintf("%s/video.mp4", post.SrcPath), output)
	if err != nil {
		return "", err
	}

	return output, nil
}

func CachePosts(site *Site) error {
	cache := &Cache{
		Version: site.Version(),
	}
	for _, post := range site.Posts {
		cache.Posts = append(cache.Posts, CachedPost{
			Directory:   post.SrcPath,
			Checksum:    post.Checksum,
			LastUpdated: time.Now(),
		})
	}
	toWrite, _ := json.Marshal(cache)
	fp, err := os.OpenFile("../build-cache.json", os.O_RDWR|os.O_CREATE|os.O_TRUNC, 0755)
	if err != nil {
		return err
	}
	fp.WriteString(string(toWrite))
	return nil
}

func BuildCache() (Cache, error) {
	jsonFile, err := os.OpenFile("../build-cache.json", os.O_RDWR, 0755)
	if err != nil {
		return Cache{}, err
	}
	defer jsonFile.Close()
	bytes, err := io.ReadAll(jsonFile)
	if err != nil {
		return Cache{}, err
	}
	var buildCache Cache
	if err := json.Unmarshal(bytes, &buildCache); err != nil {
		return Cache{}, err
	}
	return buildCache, nil
}

func truncatePublicDir() {
	dir, _ := os.ReadDir("../docs")
	exclude := []string{"img", "site.css", "me.jpg", "CNAME", "human.png", "app.js", "hole-punch", "hole-punch-privacy", "the-cabin"}
	for _, d := range dir {
		if Contains(exclude, d.Name()) {
			continue
		}
		os.RemoveAll(fmt.Sprintf("../docs/%s", d.Name()))
	}
}

func getDimensions(imageSize bimg.ImageSize) []int {
	var dimensions [2]int
	var aspectRatio int
	if imageSize.Width < imageSize.Height {
		aspectRatio = imageSize.Width / imageSize.Height
	} else if imageSize.Width > imageSize.Height {
		aspectRatio = imageSize.Height / imageSize.Width
	} else {
		aspectRatio = 1
	}
	newWidth := 1000
	newHeight := newWidth * aspectRatio
	dimensions = [...]int{newWidth, newHeight}
	return dimensions[:]
}

var headingAnchorRes = func() [6]*regexp.Regexp {
	var res [6]*regexp.Regexp
	for level := 1; level <= 6; level++ {
		res[level-1] = regexp.MustCompile(fmt.Sprintf(`(?s)<h%d id="([^"]+)">(.*?)</h%d>`, level, level))
	}
	return res
}()

var (
	// the opening letter of the first paragraph of text, which may come after
	// any number of leading images
	openingLetter = regexp.MustCompile(`(?s)^((?:\s*<p><img[^>]*></p>|\s*<figure>.*?</figure>)*)\s*<p>([A-Za-z])`)
	nextParagraph = regexp.MustCompile(`(?s)^(\s*<p)>(.*?)</p>`)
	htmlTag       = regexp.MustCompile(`<[^>]*>`)
	htmlEntity    = regexp.MustCompile(`&[a-zA-Z0-9#]+;`)
)

// roughly the amount of text that fits beside an initial at the widest
// layout. Paragraphs that end before this much text has gone by are marked
// "initial-run" so the CSS can keep the following text wrapping neatly
// around the initial.
const initialRunLength = 360

// addInitial gives a post a decorated initial on its first paragraph of text.
// The initials live in docs/img/initials, one per letter, and are drawn by
// the initial-letter tool (see the README). The opening letter stays in the
// text, so it still reads and copies normally, and the SVG is painted over it.
func addInitial(post *Post, content string) string {
	m := openingLetter.FindStringSubmatchIndex(content)
	if m == nil {
		return content
	}
	letter := content[m[4]:m[5]]
	upper := strings.ToUpper(letter)
	if _, err := os.Stat(fmt.Sprintf("../docs/img/initials/%s.svg", upper)); err != nil {
		fmt.Printf("warning: no initial %s in docs/img/initials for '%s'\n", upper, post.Config.Title)
		return content
	}

	var out strings.Builder
	out.WriteString(content[:m[3]]) // leading images
	rest := content[m[3]:]
	seen := 0
	for i := 0; ; i++ {
		p := nextParagraph.FindStringSubmatchIndex(rest)
		if p == nil || strings.Contains(rest[p[4]:p[5]], "<img") {
			break
		}
		text := htmlEntity.ReplaceAllString(htmlTag.ReplaceAllString(rest[p[4]:p[5]], ""), "x")
		seen += len([]rune(text))

		var classes []string
		if i == 0 {
			classes = append(classes, "has-initial")
		}
		if seen < initialRunLength {
			classes = append(classes, "initial-run")
		}
		out.WriteString(rest[p[2]:p[3]])
		if len(classes) > 0 {
			fmt.Fprintf(&out, ` class="%s"`, strings.Join(classes, " "))
		}
		out.WriteString(">")
		inner := rest[p[4]:p[5]]
		if i == 0 {
			fmt.Fprintf(&out, `<span class="initial" style="background-image: url(/img/initials/%s.svg)">%s</span>`, upper, letter)
			// the rest of the paragraph is wrapped so the CSS can centre it
			// beside the initial when nothing else can wrap there
			inner = `<span class="initial-text">` + inner[len(letter):] + `</span>`
		}
		out.WriteString(inner)
		out.WriteString("</p>")
		rest = rest[p[1]:]

		if seen >= initialRunLength {
			break
		}
	}
	out.WriteString(rest)
	return out.String()
}

func addHeadingAnchors(html string) string {
	for level := 1; level <= 6; level++ {
		replacement := fmt.Sprintf(`<h%d id="$1"><a href="#$1" class="heading-anchor">$2</a></h%d>`, level, level)
		html = headingAnchorRes[level-1].ReplaceAllString(html, replacement)
	}
	return html
}

var (
	previewSkipTagRe = regexp.MustCompile(`(?i)^</?(a|img|video|source|iframe)\b`)
	referenceRe      = regexp.MustCompile(`\s*\[\d+\]`)
)

// renders the first top-level paragraph that has text in it, leaving out any images, videos,
// links or references e.g. [1]
func renderPreview(doc ast.Node, flags html.Flags) string {
	for _, node := range doc.GetChildren() {
		para, ok := node.(*ast.Paragraph)
		if !ok || !hasText(para) {
			continue
		}
		var renderer *html.Renderer
		renderer = html.NewRenderer(html.RendererOptions{
			Flags: flags,
			RenderNodeHook: func(w io.Writer, node ast.Node, entering bool) (ast.WalkStatus, bool) {
				return previewHook(renderer, w, node)
			},
		})
		return strings.TrimSpace(string(markdown.Render(para, renderer)))
	}
	return ""
}

// markdown images and links are their own node types, but raw html tags need matching by name
func previewHook(renderer *html.Renderer, w io.Writer, node ast.Node) (ast.WalkStatus, bool) {
	switch node := node.(type) {
	case *ast.Image:
		return ast.SkipChildren, true
	case *ast.Link:
		// footnote references have no text worth keeping
		if node.NoteID > 0 {
			return ast.SkipChildren, true
		}
		// drop the anchor tag but still render the link text
		return ast.GoToNext, true
	case *ast.HTMLSpan:
		if previewSkipTagRe.Match(node.Literal) {
			return ast.GoToNext, true
		}
	case *ast.Text:
		if referenceRe.Match(node.Literal) {
			stripped := *node
			stripped.Literal = referenceRe.ReplaceAll(node.Literal, nil)
			renderer.Text(w, &stripped)
			return ast.GoToNext, true
		}
	}
	return ast.GoToNext, false
}

func hasText(para *ast.Paragraph) bool {
	found := false
	ast.WalkFunc(para, func(node ast.Node, entering bool) ast.WalkStatus {
		switch node := node.(type) {
		case *ast.Image:
			return ast.SkipChildren
		case *ast.Text:
			if len(bytes.TrimSpace(node.Literal)) > 0 {
				found = true
				return ast.Terminate
			}
		}
		return ast.GoToNext
	})
	return found
}

// an image with a title that sits alone in its paragraph, e.g. ![alt](./1.jpg "A caption"),
// is rendered as a <figure> with the title as its <figcaption>
func figureHook(w io.Writer, node ast.Node, entering bool) (ast.WalkStatus, bool) {
	para, ok := node.(*ast.Paragraph)
	if !ok {
		return ast.GoToNext, false
	}
	img := captionedImage(para)
	if img == nil {
		return ast.GoToNext, false
	}
	if entering {
		io.WriteString(w, "<figure>")
	} else {
		io.WriteString(w, "<figcaption>")
		html.EscapeHTML(w, img.Title)
		io.WriteString(w, "</figcaption></figure>\n\n")
	}
	// the image itself is still rendered by the default renderer
	return ast.GoToNext, true
}

func captionedImage(para *ast.Paragraph) *ast.Image {
	var img *ast.Image
	for _, child := range para.GetChildren() {
		switch child := child.(type) {
		case *ast.Image:
			if img != nil {
				return nil
			}
			img = child
		case *ast.Text:
			if len(bytes.TrimSpace(child.Literal)) > 0 {
				return nil
			}
		default:
			return nil
		}
	}
	if img == nil || len(img.Title) == 0 {
		return nil
	}
	return img
}

func replaceImagePaths(html string, imageMap map[string]string) (string, error) {
	// e.g. "./my-image.jpeg" -> "/post-slug/1.jpg"
	for src, pub := range imageMap {
		html = strings.Replace(html, src, pub, -1)
	}
	return html, nil
}

func copyFile(src, dst string) error {
	sourceFile, err := os.Open(src)
	if err != nil {
		return err
	}
	defer sourceFile.Close()

	destinationFile, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer destinationFile.Close()

	_, err = io.Copy(destinationFile, sourceFile)
	if err != nil {
		return err
	}

	return nil
}
