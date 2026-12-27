// Static woodland in metres, beyond the walkable garden. One shared spray of
// needles is turned and tilted around each stem to give the crowns depth.
export function woodland(ground){
    let seed=7398
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const {sin,cos,PI,hypot,max,min,abs}=Math
    const spray=document.createElement('canvas')
    spray.width=512;spray.height=384
    const ctx=spray.getContext('2d')
    function stroke(x,y,u,v,width,value){
        ctx.strokeStyle=`rgb(${value},${value},${value})`
        ctx.lineWidth=width
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
    }
    function shoot(x,y,angle,len){
        const dx=cos(angle),dy=sin(angle),tone=85+rand()*105
        stroke(x,y,x+dx*len,y+dy*len,4,tone*.7)
        for(let i=0;i<len*1.7;i++){
            const t=rand(),a=angle+(i%2?1:-1)*(.26+rand()*1.1)
            const l=(7+rand()*14)*(1-.56*t)
            const u=x+dx*t*len,v=y+dy*t*len
            stroke(u,v,u+cos(a)*l,v+sin(a)*l,1+rand()*2,tone+rand()*60)
        }
    }
    stroke(0,192,460,192,6,62)
    for(let i=0;i<36;i++){
        const t=i/36,x=26+t*400,side=i%2?1:-1
        const a=side*(.48+rand()*.78),l=(.72+rand()*.35)*(148-96*t)
        stroke(x,192,x+l*cos(a),192+l*sin(a),4,76)
        for(let j=0;j<12;j++){
            const f=.13+j*.075
            shoot(x+f*l*cos(a),192+f*l*sin(a),a+(j%2?1:-1)*(.3+rand()*.62),23+rand()*38)
        }
    }
    shoot(436,192,0,65)

    const vertices=[]
    function quad(a,b,c,d){
        vertices.push(...a,...b,...c,...a,...c,...d)
    }
    // Overlap the bank below the turf, then rise into gently undulating
    // woodland. Leave the north shore open towards the observation sightline.
    function floor(x,y){
        const edge=max(-x-4.6,x-4.8+.28*y,-y-12)
        const rise=min(1,max(0,edge*.24))
        return -.47-.026*max(0,min(8,-y-5))**1.44+
            rise*(1.58+.55*sin(.35*x+.19*y)+.34*cos(.56*y-.27*x))+
            .065*sin(x*1.82+y)*cos(y*1.7)-max(0,y-2.8)*.42
    }
    function land(x,y){return [x,y,floor(x,y),0,0,-1]}
    for(let x=-23;x<23;x+=.5)for(let y=-29;y<10;y+=.5){
        if(y>=-11&&x>=-4&&x<4-.28*y)continue
        if(y>=2.5&&abs(x+.25)<3+.68*(y-2.5))continue
        quad(land(x,y),land(x+.5,y),land(x+.5,y+.5),land(x,y+.5))
    }
    // Tufts cross the end of the old turf mesh, leaving room for the path.
    for(let i=0;i<5000;i++){
        const x=rand()*14-6,y=-11.55-rand()*4.5
        if(abs(x-1.05-.4*(-y-3.85)-.39*sin((-y-3.85)*1.15))<.41)continue
        const z=max(floor(x,y),ground(x,y))-.06,h=.13+rand()*.29
        const w=h*.37,light=.6+rand()*.58
        quad([x-w,y,z,0,0,light],[x+w,y,z,0,1,light],
             [x+w-.06,y+.04,z+h,1,1,light],[x-w-.06,y+.04,z+h,1,0,light])
    }
    const trees=[]
    function pine(x,y,h,radius,bare){
        const z=max(floor(x,y),ground(x,y))-.16
        const lean=(rand()-.5)*h*.056,shade=.68+rand()*.46
        const sides=h>5?8:5,thick=.014*h
        function bark(i,t){
            const a=2*PI*i/sides,w=thick*(1.03-t)
            return [x+cos(a)*w+lean*t,y+sin(a)*w,z+h*t,i/sides,t,-2]
        }
        for(let i=0;i<sides;i++)quad(bark(i,0),bark(i+1,0),bark(i+1,1),bark(i,1))
        const count=h<4?36:hypot(x,y+5)>14?65:112
        const turn=rand()*6.28
        for(let i=0;i<count;i++){
            const f=i/count,t=bare+(1-bare)*f,a=turn+i*2.4+rand()*.55
            const l=radius*(.8+rand()*.43)*(.065+.935*(1-f)**.72)
            const spread=l*(.33+rand()*.21),roll=(rand()-.5)*1.8
            const drop=l*(.26+rand()*.33-.93*f)
            const light=shade*(.55+.45*f)*(.65+.65*rand())
            function tip(u,s){
                const w=spread*s*cos(roll)
                return [x+lean*t+cos(a)*l*u-sin(a)*w,y+sin(a)*l*u+cos(a)*w,
                    z+h*t-u*drop+spread*s*sin(roll),u,(1+s)/2,light]
            }
            quad(tip(0,-1),tip(1,-1),tip(1,1),tip(0,1))
        }
    }
    // Keep the stepping stones and the dry stone wall clear. Jitter spacing
    // independently of tree size so neighbouring crowns can overlap.
    function clearing(x,y){
        if(y>1.5)return abs(x)<5.4+.70*(y-1.5)
        if(y< -13.8)return false
        return x> -6.35&&x<6.45-.225*y
    }
    for(let i=0;i<1400;i++){
        const x=rand()*42-21,y=rand()*36-28
        if(clearing(x,y)||trees.some(([a,b])=>(a-x)**2+(b-y)**2<5.4))continue
        trees.push([x,y])
    }
    trees.sort(([x,y],[u,v])=>hypot(x,y+5)-hypot(u,v))
    for(const [x,y] of trees){
        const h=7+rand()*9
        pine(x,y,h,min(3.2,h*(.17+rand()*.085)),.09+rand()*.33)
    }
    for(let i=0;i<190;i++){
        const y=rand()*21-16,x=rand()*24-11
        if(y>2&&abs(x)<4+.85*(y-2))continue
        if(y> -12.7&&x> -5.25&&x<5.65-.22*y)continue
        if(y< -11&&abs(x-4.7)<1.1)continue
        const h=1.25+rand()*3.2
        pine(x,y,h,.29*h,.075)
    }
    return {spray,data:new Float32Array(vertices)}
}
