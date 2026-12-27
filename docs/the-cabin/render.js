import {woodland} from './pines.js'
// Metres, Z up, +Y towards the lake. Same coordinate system as the Blender scene.
const common = `#version 300 es
precision highp float;
uniform vec3 eye, forward, right, up;
uniform vec2 span;
uniform float door;
uniform vec2 resolution;
uniform float time;
`
const film=`
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 grade(vec3 c){
    vec2 p=gl_FragCoord.xy/resolution-.5;
    c*=1.045-.56*dot(p,p);
    return c+(grain(gl_FragCoord.xy+floor(time*24.))-.5)*.024;
}`
const skyVS=common+`
out vec3 ray;
void main(){
    vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
    ray=forward+right*v.x*span.x+up*v.y*span.y;
    gl_Position=vec4(v,1.,1.);
}`
const skyFS=common+film+`
in vec3 ray;
uniform sampler2D landscape;
uniform float flash,replyFlash;
uniform float rainLevel;
out vec4 pixel;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float clouds(vec2 p){
    float n=0.,a=.55;
    for(int i=0;i<4;i++){n+=a*vnoise(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}
    return n;
}
float spot(vec2 p,vec2 center,float radius){
    vec2 d=(p-center)/radius;
    return exp(-dot(d,d)*2.)+.22*exp(-dot(d,d)*.32);
}
void main(){
    vec3 dir=normalize(ray);
    float az=atan(dir.x,dir.y),el=asin(dir.z);
    float x=az*.63662+.68;
    float y=.478-el*1.02;
    vec2 uv=vec2(x,clamp(y,.004,.997));
    // Follow the painted shoreline in both halves of the mirrored panorama.
    float shoreX=(1.-abs(mod(x,2.)-1.))*1600.;
    float shore=(499.+6.*sin(shoreX/110.)+5.*sin(shoreX/47.))/900.;
    float depth=max(0.,uv.y-shore);
    float water=smoothstep(.005,.085,depth);
    vec3 c=texture(landscape,uv).rgb;
    if(depth>.005){
        // Wind breaks up the reflection in long, shallow strokes. Compress
        // them into the shore haze; individual crests disappear at that scale.
        vec2 wind=vec2(shoreX*.014,log(1.+depth*12.)*46.);
        float swell=vnoise(wind+vec2(time*.19,-time*.24))-.5;
        float chop=vnoise(wind*2.3+vec2(-time*.27,time*.16))-.5;
        vec2 slope=vec2(swell*.008,(swell+.4*chop)*.018)*water;
        vec2 reflection=vec2(uv.x,shore-depth*.65)+slope;
        vec3 fells=texture(landscape,reflection).rgb;
        c=mix(c,fells*vec3(.66,.71,.79),water*.32);
        c+=water*(swell+.45*chop)*vec3(.024,.030,.040);
    }
    c=mix(c,vec3(.06,.082,.17),smoothstep(.0,.66,-y));
    c=mix(c,vec3(.09,.14,.23),smoothstep(.92,1.5,y));
    // Slow rain-cloud canopy drifting over the valley.
    float cl=clouds(vec2(az*1.7+time*.012,el*3.6+time*.004));
    c*=mix(.80,1.03,cl);
    c=mix(c,vec3(.21,.23,.36),.22*smoothstep(.26,.78,y)*(.35+.65*cl));
    c=mix(c,vec3(.26,.29,.42),.08*smoothstep(.26,.0,y));
    // Only the distant tower's fog-softened red lights are visible in the right-hand mountain.
    // At the reference standing view (yaw .15), the column aligns with the reticle.
    vec2 towerP=vec2(az-.15,el);
    c+=vec3(1.,.018,.008)*spot(towerP,vec2(0.,.120),.006)*.62;
    c+=vec3(1.,.018,.008)*spot(towerP,vec2(0.,.070),.006)*.52;
    c+=vec3(1.,.018,.008)*spot(towerP,vec2(0.,.020),.006)*.42;
    float beacon=.04+.96*pow(max(0.,sin(time*2.35)),6.);
    if(flash>=0.)beacon=flash;
    c+=vec3(1.,.028,.012)*spot(towerP,vec2(0.,.170),.008)*beacon*1.15;
    vec2 replyP=vec2(az+.42,el);
    c+=vec3(.08,1.,.32)*spot(replyP,vec2(0.,.115),.009)*max(0.,replyFlash)*1.35;
    // Rain beads and runnels sliding down the outside of the window panes.
    if(abs(eye.x)<3.45&&abs(eye.y)<2.45&&eye.z<4.75&&abs(dir.y)>.004){
        float wy=dir.y>0.?2.42:-2.42,tg=(wy-eye.y)/dir.y;
        float gx=eye.x+dir.x*tg,gz=eye.z+dir.z*tg;
        bool pane=(gx>-2.93&&gx<-.36)||(gx>1.96&&gx<3.06);
        if(tg>0.&&pane&&gz>.902&&gz<2.308){
            float seed=dir.y>0.?3.7:57.3,drops=0.;
            for(int k=0;k<2;k++){
                float fk=float(k),cw=k==0?.060:.036,off=seed*1.3+fk*7.1;
                float col=floor((gx+off)/cw);
                float h1=hash(vec2(col+fk*31.,seed)),h2=hash(vec2(col*1.7+fk*13.,seed+4.)),h3=hash(vec2(col*.3+fk*5.,seed+9.));
                float gauge=step(k==0?.52:.64,h1),speed=(.030+.040*h2)*(k==0?1.:1.55);
                float headY=2.36-fract(time*speed+h3)*1.52;
                float xc=col*cw+cw*(.3+.4*h2)+sin(gz*(9.+8.*h3)+h1*40.)*.007+sin(gz*41.+h2*18.)*.002-off;
                float dx=gx-xc,dy=gz-headY,r=.0065+.0065*h2;
                float head=1.-smoothstep(r*.38,r,length(vec2(dx,dy*.92)));
                float trail=exp(-pow(dx/(.0024+.0016*h3),2.))*smoothstep(0.,.014,dy)*(1.-smoothstep(0.,.34+.34*h1,dy));
                trail*=.72+.28*sin(dy*95.+h1*25.);
                drops+=gauge*max(head,trail*.62);
            }
            vec2 cell=vec2(.027,.032);float row=floor(gz/cell.y);
            vec2 q=vec2(gx/cell.x+.5*mod(row,2.),gz/cell.y),id=floor(q),f=fract(q)-.5;
            float present=smoothstep(.83,.95,hash(id+seed));
            vec2 ctr=(vec2(hash(id+3.1+seed),hash(id+5.7+seed))-.5)*.55;
            float rad=.055+.2*pow(hash(id+8.3+seed),2.2);
            drops+=(1.-smoothstep(rad*.4,rad,length((f-ctr)*vec2(1.,1.22))))*present*.48;
            drops=clamp(drops,0.,1.5);
            c+=rainLevel*drops*(vec3(.15,.185,.26)+c*.22);
            c=mix(c,vec3(.19,.22,.33),(1.-smoothstep(.90,1.06,gz))*.22);
        }
    }
    pixel=vec4(grade(c*vec3(.93,.925,1.02)),1);
}`
const worldVS=common+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float occlusion;
layout(location=3) in vec4 colour;
layout(location=4) in vec2 tex;
uniform int group;
uniform float topLight;
uniform float tap;
uniform float water;
uniform float coffee;
uniform float machineCoffee;
uniform float coffeeStream;
uniform float custardCreams;
uniform ivec4 evidenceVisible;
uniform vec2 grahamEvidence;
uniform int wallStage;
uniform float safelights;
uniform vec4 storageA[32];
uniform vec4 storageB[32];
uniform float aloeLift,keyCollected,filmsPlaced,hikingPlaced,goldfinchMoved;
uniform float photoHeld;
uniform float phoneHeld;
uniform float optic;
out vec3 P,N,base;
out float ao;
out vec2 uv;
flat out int tag;
vec3 rotateQuat(vec4 q,vec3 v){
    return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
}
vec4 rotationQuat(mat3 m){
    float trace=m[0][0]+m[1][1]+m[2][2];
    if(trace>0.){
        float s=sqrt(trace+1.)*2.;
        return vec4((m[1][2]-m[2][1])/s,(m[2][0]-m[0][2])/s,
                    (m[0][1]-m[1][0])/s,.25*s);
    }
    if(m[0][0]>m[1][1]&&m[0][0]>m[2][2]){
        float s=sqrt(1.+m[0][0]-m[1][1]-m[2][2])*2.;
        return vec4(.25*s,(m[1][0]+m[0][1])/s,(m[2][0]+m[0][2])/s,
                    (m[1][2]-m[2][1])/s);
    }
    if(m[1][1]>m[2][2]){
        float s=sqrt(1.+m[1][1]-m[0][0]-m[2][2])*2.;
        return vec4((m[1][0]+m[0][1])/s,.25*s,(m[2][1]+m[1][2])/s,
                    (m[2][0]-m[0][2])/s);
    }
    float s=sqrt(1.+m[2][2]-m[0][0]-m[1][1])*2.;
    return vec4((m[2][0]+m[0][2])/s,(m[2][1]+m[1][2])/s,.25*s,
                (m[0][1]-m[1][0])/s);
}
void main(){
    P=position/2048.; N=normal; base=colour.rgb/255.; ao=occlusion; uv=tex; tag=int(colour.w);
    if(int(colour.w)==10)P.z+=(topLight-.5)*.012;
    if(tag==113)P.z+=(safelights-.5)*.012;
    if((tag==109&&wallStage>=2)||(tag==110&&wallStage!=2)||(tag==111&&wallStage!=4)){
        gl_Position=vec4(2.,2.,2.,1.);return;
    }
    if((tag==57&&filmsPlaced<.5)||(tag==123&&hikingPlaced<.5)||(tag==124&&hikingPlaced>.5)){gl_Position=vec4(2.,2.,2.,1.);return;}
    if(tag==12){
        vec3 pivot=vec3(3.25,-1.10,.975),q=P-pivot;
        float a=(tap-.5)*.65;
        P.x=pivot.x+cos(a)*q.x+sin(a)*q.z;
        P.z=pivot.z-sin(a)*q.x+cos(a)*q.z;
    }
    if(tag==13){
        if(tap<.005){gl_Position=vec4(2.,2.,2.,1.);return;}
        float t=clamp((1.155-P.z)/.407,0.,1.);
        float bottom=mix(.748,.858,clamp(water,0.,1.));
        P.z=mix(1.155,bottom,t*tap);
    }
    if(tag==14){
        if(water<.005){gl_Position=vec4(2.,2.,2.,1.);return;}
        float f=clamp(water,0.,1.);
        P.x=2.98+(P.x-2.98)*mix(.733333,1.,f);
        P.y=-1.10+(P.y+1.10)*mix(.745455,1.,f);
        P.z=mix(.748,.858,f);
    }
    if(tag==15){
        if(coffee<.01){gl_Position=vec4(2.,2.,2.,1.);return;}
        P.z-=(1.-coffee)*.075;
    }
    if(tag==48){
        if(machineCoffee<.01){gl_Position=vec4(2.,2.,2.,1.);return;}
        P.z-=(1.-machineCoffee)*.07;
    }
    if(tag==49){
        if(coffeeStream<.005){gl_Position=vec4(2.,2.,2.,1.);return;}
        float t=clamp((1.185-P.z)/.165,0.,1.);
        P.z=mix(1.185,1.02,t*coffeeStream);
    }
    if(tag>=102&&tag<=108&&evidenceVisible[(tag-102)/2]==0){gl_Position=vec4(2.,2.,2.,1.);return;}
    if(tag==115&&grahamEvidence.x<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
    if((tag==116||tag==117)&&grahamEvidence.y<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
    if(tag==101){
        if(custardCreams<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec4 a=storageA[7],b=storageB[7];
        P+=b.xyz*(a.x*.30);
    }
    if(tag>=64&&tag<96){
        int i=tag-64;
        vec4 a=storageA[i],b=storageB[i];
        vec3 q=P-a.yzw;
        if(abs(b.w)<.5){
            P+=b.xyz*(a.x*.30);
        }else{
            float angle=a.x*b.w*1.35;
            vec3 axis=normalize(b.xyz);
            float c=cos(angle),s=sin(angle);
            vec3 rotated=q*c+cross(axis,q)*s+axis*dot(axis,q)*(1.-c);
            P=a.yzw+rotated;
            N=N*c+cross(axis,N)*s+axis*dot(axis,N)*(1.-c);
        }
    }
    if(tag==118){
        vec3 pivot=vec3(3.025,1.89,1.09),q=P-pivot;
        float a=aloeLift*3.14159265,c=cos(a),s=sin(a);
        P=pivot+vec3(c*q.x+s*q.z-.22*aloeLift,q.y,-s*q.x+c*q.z);
        N=vec3(c*N.x+s*N.z,N.y,-s*N.x+c*N.z);
    }
    if(tag==119&&(aloeLift<.35||keyCollected>.5)){gl_Position=vec4(2.,2.,2.,1.);return;}
    if(tag==120){
        if(filmsPlaced>.5||storageA[19].x<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
        P.x-=storageA[19].x*.30;
    }
    if(tag==121){
        float t=goldfinchMoved;
        if(t<.01&&storageA[31].x<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
        P+=vec3(storageA[31].x*.30*(1.-t),0.,0.);
        P+=vec3(3.63,2.06,.244)*t;
        P.z+=sin(t*3.14159265)*.16;
    }
    if(tag==122)P.x-=storageA[19].x*.30;
    if(optic>.01&&tag==52){
        gl_Position=vec4(2.,2.,2.,1.);return;
    }
    if(tag==51&&photoHeld>.0001){
        // The sheet's baked axes are X=-90 degrees followed by Z=.14 radians.
        vec3 origin=vec3(-1.13,1.54,.813);
        vec3 u=vec3(cos(.14),sin(.14),0.),v=vec3(-sin(.14),cos(.14),0.);
        mat3 rotation=mat3(right,up,-forward)*transpose(mat3(u,v,vec3(0.,0.,1.)));
        vec4 q=rotationQuat(rotation);
        if(q.w<0.)q=-q;
        q=normalize(mix(vec4(0.,0.,0.,1.),q,photoHeld));
        vec3 center=mix(origin,eye+forward*.48+up*(-.06),photoHeld);
        P=center+rotateQuat(q,P-origin);
        N=rotateQuat(q,N);
    }
    vec3 phoneOrigin=vec3(.02,-2.28172886,1.47),phoneCenter=phoneOrigin;
    vec4 phoneQ=vec4(0.,0.,0.,1.);
    float phoneScale=1.;
    if(phoneHeld>.0001){
        vec3 tz=normalize(right*.18+up*.94-forward*.28);
        vec3 ty=normalize(forward*.92-right*.38);
        vec3 tx=normalize(cross(ty,tz));
        ty=normalize(cross(tz,tx));
        vec4 q=rotationQuat(mat3(tx,ty,tz));
        if(q.w<0.)q=-q;
        float angle=2.*acos(clamp(q.w,-1.,1.));
        vec3 axis=length(q.xyz)>.00001?normalize(q.xyz):vec3(0.,0.,1.);
        float a=(6.28318530718-angle)*phoneHeld;
        phoneQ=normalize(vec4(-axis*sin(a*.5),cos(a*.5)));
        phoneCenter=mix(phoneOrigin,eye+forward*.32+right*.10-up*.03,phoneHeld);
        phoneScale=mix(1.,.68,phoneHeld);
    }
    if(tag==61&&phoneHeld>.0001){
        P=phoneCenter+rotateQuat(phoneQ,(P-phoneOrigin)*phoneScale);
        N=rotateQuat(phoneQ,N);
    }
    if(tag==62){
        vec3 restingEnd=vec3(.01881249,-2.31564045,1.30521154);
        vec3 baseEnd=vec3(.04877292,-2.36394167,1.31691337);
        vec3 heldEnd=phoneCenter+rotateQuat(phoneQ,(restingEnd-phoneOrigin)*phoneScale);
        vec3 end=mix(restingEnd,heldEnd,phoneHeld);
        float handleDistance=distance(P,restingEnd),baseDistance=distance(P,baseEnd);
        float weight=smoothstep(-.028,.028,baseDistance-handleDistance);
        P+=(end-restingEnd)*weight;
    }
    if(group==3){
        vec2 hinge=vec2(.47,-2.76);
        mat2 rot=mat2(cos(door),sin(door),-sin(door),cos(door));
        P.xy=hinge+rot*(P.xy-hinge); N.xy=rot*N.xy;
    }
    vec3 p=P-eye;
    float z=dot(p,forward);
    gl_Position=vec4(vec2(dot(p,right),dot(p,up))/span,1.001*z-.049,z);
}`
const pineFloor=`
vec3 forestFloor(vec2 p,float d){
    float moss=texture(noiseMap,p*.034).r+.6*texture(noiseMap,p*.24).r;
    return mix(vec3(.075,.081,.052)*moss,vec3(.235,.261,.395),.94*(1.-exp(-max(d-2.,0.)*.048)));
}`
const worldFS=common+film+`
in vec3 P,N,base;
in float ao;
in vec2 uv;
flat in int tag;
uniform sampler2D atlas,crt,noiseMap,surveyMap,landscape,positives,phoneMap,notebookMap,storyDesk1,storyDesk2,storyPostit;
uniform sampler2D evidenceMap,reportMap,signalMap,wallArt;
`+pineFloor+`
uniform float lightTable;
uniform float topLight;
uniform float deskLight;
uniform float cabinetLight;
uniform float safelights,inscription;
uniform float pullLight;
uniform float water;
uniform float wash;
out vec4 pixel;
float noiseAt(vec2 p){return texture(noiseMap,p/256.).r-.5;}
float sq(vec3 p){return dot(p,p);}
vec3 light(vec3 n,vec3 at,vec3 c,float radius){
    vec3 v=at-P;
    return c*(.25+.75*max(0.,dot(n,normalize(v))))/(1.+sq(v)/(radius*radius));
}
void main(){
    vec3 n=normalize(N); vec3 view=eye-P;
    if(dot(n,view)<0.) n=-n;
    float below=1.-smoothstep(4.76,4.85,P.z+.65*abs(P.y));
    float indoors=(1.-smoothstep(2.42,2.67,abs(P.y)))*(1.-smoothstep(3.38,3.53,abs(P.x)))*below;
    vec3 albedo=base;
    vec2 v=P.xy+P.z*vec2(.57,1.34);
    if(tag>=125&&tag<=130){
        int tile=tag-125;
        vec2 origin=vec2(tile%4,tile/4)*vec2(512.,768.)+2.5;
        vec2 size=vec2(507.,763.);
        if(tag==130){origin=vec2(514.5,1107.5);size=vec2(507.,88.);}
        vec4 ink=texture(wallArt,(origin+vec2(uv.x,1.-uv.y)*size)/vec2(2048.,1536.));
        if(ink.a<.5)discard;
        albedo=ink.rgb;
    }else if(tag==59){
        albedo=texture(atlas,(vec2(1024.,1036.)+vec2(uv.x,1.-uv.y)*vec2(680.,1000.))/2048.).rgb;
    }else if(tag==53){
        albedo=texture(surveyMap,vec2(uv.x,1.-uv.y)).rgb;
    }else if(tag==121){
        albedo=texture(atlas,(vec2(514.5,1482.5)+vec2(uv.x,1.-uv.y)*507.)/2048.).rgb;
    }else if((tag>=16&&tag<48)||tag==51){
        int page=tag==51?32:tag-16;
        vec2 origin=vec2(page%8,page/8)*256.;
        albedo=texture(atlas,(origin+2.+vec2(uv.x,1.-uv.y)*252.)/2048.).rgb;
    }
    if(tag==61||tag==62||tag==63){
        albedo=texture(phoneMap,vec2(uv.x,1.-uv.y)).rgb;
    }
    if(tag==97){
        albedo=texture(notebookMap,vec2(1.-uv.x,1.-uv.y)).rgb;
    }
    if(tag==102||tag==108)albedo=texture(reportMap,vec2(uv.x*.5,1.-uv.y)).rgb;
    if(tag==104)albedo=texture(evidenceMap,vec2(uv.x,1.-uv.y)).rgb;
    if(tag==106)albedo=texture(signalMap,vec2(uv.x,1.-uv.y)).rgb;
    if(tag==115||tag==116)albedo=texture(reportMap,vec2(.5+uv.x*.5,1.-uv.y)).rgb;
    if(tag==98)albedo=texture(storyDesk1,vec2(uv.x,1.-uv.y)).rgb;
    if(tag==99)albedo=texture(storyDesk2,vec2(uv.x,1.-uv.y)).rgb;
    if(tag==100)albedo=texture(storyPostit,vec2(uv.x,1.-uv.y)).rgb;
    if(tag==2||tag==3||tag==112){
        vec2 coord=(tag==2?vec2(P.x+P.y,P.z):vec2(P.x,P.y+P.z));
        vec2 scale=(tag==2?vec2(67.,3.):vec2(3.,67.));
        albedo*=1.+.24*noiseAt(coord*scale)+.18*noiseAt(coord*scale*3.7);
    }
    if(tag==109)albedo=vec3(.38,.46,.37);
    if(tag==114)albedo=texture(atlas,(vec2(280.,1028.)+vec2(uv.x,1.-uv.y)*vec2(720.,288.))/2048.).rgb;
    if(tag==4||tag==5||tag==6||tag==109){
        float fleck=.54*noiseAt(v*6.)+.42*noiseAt(v*29.)+.38*noiseAt(v*120.);
        albedo*=1.+fleck;
    }
    if(tag==5)albedo*=.90+.38*noiseAt(P.xy*2.);
    vec3 sky=vec3(.49,.57,.86)*(.72+.48*n.z+.23*n.x)+vec3(.14,.12,.16);
    vec3 porch=light(n,vec3(1.05,-3.08,2.32),vec3(2.35,1.74,1.08),.83);
    vec3 glow=light(n,vec3(-1.7,-3.,1.57),vec3(1.36,.67,.28),.97);
    vec3 outside=sky+(glow+porch)*below*smoothstep(1.96,2.55,-P.y);
    if(P.z<.25){
        float wall=max(abs(P.y)-2.67,abs(P.x)-3.68);
        outside*=.28+.72*smoothstep(-.08,.52,wall);
    }
    vec3 inside=vec3(.30,.27,.32);
    inside+=light(n,vec3(-1.68,-.825,2.29),vec3(1.26,.84,.50),1.5)*topLight;
    inside+=light(n,vec3(1.68,.33,2.29),vec3(1.15,.74,.43),1.35)*topLight;
    // Linear safelights under the cupboard rail, with spill below the hood.
    vec3 redSource=vec3(3.10,clamp(P.y,-2.24,-.24),1.73);
    float safe=(1.-smoothstep(1.79,1.94,P.z))*(1.-smoothstep(.72,1.65,length(P-redSource)));
    inside+=light(n,redSource,vec3(2.1,.035,.016),.52)*safe*safelights;
    inside+=light(n,vec3(0.,0.,3.2),vec3(.74,.53,.35),2.1)*smoothstep(2.3,3.,P.z)*topLight;
    inside+=light(n,vec3(.41,1.74,1.335),vec3(2.65,1.69,.92),.46)*(1.-smoothstep(1.18,1.52,P.z))*deskLight;
    inside+=light(n,vec3(-.4,1.53,1.21),vec3(.29,.55,.97),.46);
    inside+=light(n,vec3(1.54,1.69,1.02),vec3(.79,.96,1.18),.32)*lightTable*smoothstep(.7,.82,P.z);
    vec3 cabinetSource=vec3(-3.070,-.942,1.318);
    vec3 cabinetRay=P-cabinetSource;
    float cabinetAim=dot(cabinetRay*inversesqrt(max(dot(cabinetRay,cabinetRay),.0001)),normalize(vec3(-.282,.871,.403)));
    float cabinetCone=smoothstep(-.35,.55,cabinetAim);
    inside+=light(n,cabinetSource,vec3(2.20,1.15,.55),1.25)*cabinetLight*cabinetCone;
    inside+=light(n,vec3(.12,-2.20,2.06),vec3(2.4,1.55,.92),1.20)*pullLight;
    inside+=light(n,vec3(.14,2.73,2.),vec3(.53,.69,1.15),1.62);
    vec3 c=albedo*mix(outside,inside,indoors)*(.17+.83*ao);
    if(tag==114){
        // The exterior lamp stays on. Its pool falls away as the door swings inward.
        float pool=exp(-sq((P-vec3(1.05,-2.84,1.82))*vec3(1.9,3.,1.65)));
        c=albedo*(sky*.68+pool*vec3(1.18,.89,.56));
    }
    // Rain-soaked exterior: cooler, darker and with a cold sky sheen.
    float wet=(.84+.16*noiseAt(v*16.))*(1.-indoors);
    c*=mix(1.,wet,.58);
    c+=vec3(.15,.19,.3)*pow(max(0.,1.-abs(dot(n,normalize(view)))),3.)*(1.-indoors)*.19;
    if(tag==9||tag==61||tag==62||tag==63){
        vec3 V=normalize(eye-P),L=normalize(vec3(.08,.08,2.8)-P);
        float spec=pow(max(0.,dot(n,normalize(L+V))),36.);
        c+=mix(vec3(.98,.88,.76),vec3(.56,.66,.78),1.-indoors)*spec*.55;
    }
    if(indoors>.4&&P.z<.045){
        float desk=max(abs(P.x)-3.395,abs(P.y-1.89)-.52);
        c*=.58+.42*smoothstep(-.12,.43,desk);
        c*=.52+.48*smoothstep(0.,.54,distance(P.xy,vec2(-.39,.89)));
    }
    if(tag==1||tag==11||tag==50){
        c=mix(vec3(1.,.56,.21),vec3(1.,.93,.75),base.g*base.g);
        if(tag==11)c*=topLight;
        if(tag==50)c*=deskLight;
    }
    if(tag==60)c+=vec3(1.,.73,.38)*cabinetLight*1.8;
    if(tag==96){
        c=mix(vec3(.30,.27,.23),vec3(1.,.86,.58),pullLight);
        c+=vec3(1.,.65,.28)*pullLight*.8;
    }
    if(tag==54)c=mix(vec3(.115,.022,.019),vec3(1.,.045,.019),safelights);
    if(tag==112&&inscription>0.&&abs(n.x)>.95){
        vec2 st=vec2(.5+sign(P.x)*(P.y+.36)/1.84,.5-(P.z-2.94)/.169);
        if(all(greaterThan(st,vec2(0.)))&&all(lessThan(st,vec2(1.)))){
            vec3 mask=texture(atlas,(vec2(4.,1320.)+st*vec2(1000.,120.))/2048.).rgb;
            vec2 fade=smoothstep(vec2(0.),vec2(.018,.13),min(st,1.-st));
            c+=inscription*vec3(.37,1.,.48)*dot(mask,vec3(.84,.69,.52))*fade.x*fade.y;
        }
    }
    if(tag==110){
        vec2 st=vec2(uv.x,1.-uv.y);
        if(min(st.x,1.-st.x)<.026+.042*noiseAt(st*14.)||min(st.y,1.-st.y)<.009+.009*sin(st.x*14.))discard;
        c=texture(atlas,(vec2(4.,1480.)+st*vec2(504.,432.))/2048.).rgb*vec3(.79,.85,.99);
    }
    if(tag==111)c=vec3(.22,.24,.33);
    if(tag==55){
        vec2 edge=abs(P.xy-vec2(1.54,1.69))/vec2(.3035,.2075);
        c=mix(c,vec3(.88,.96,1.)*(1.-.19*smoothstep(.84,1.,max(edge.x,edge.y))),lightTable);
    }
    if(tag==58)c=mix(c,vec3(1.,.22,.03),lightTable);
    if(tag==56){
        // Drying negatives have six exposures per strip.
        float edge=min(uv.x,1.-uv.x),frame=uv.y*6.;
        if(abs(edge-.074)<.037&&abs(fract(frame*8.)-.5)<.22)discard;
        float offset=fract(floor(frame)*.137+P.y*.38);
        vec2 crop=vec2(.07+.76*offset+.15*fract(frame),.355+.26*uv.x);
        float density=dot(texture(landscape,crop).rgb,vec3(.3,.56,.14));
        float exposure=clamp(1.28-density*2.15,.055,.93);
        float imageArea=step(.156,edge)*step(.035,fract(frame))*step(fract(frame),.965);
        vec3 negative=mix(vec3(.15,.065,.032),vec3(.98,.68,.38)*exposure,imageArea);
        c=negative*mix(vec3(.15,.14,.16),vec3(.85,.19,.10),safelights);
    }
    if(tag==57||tag==120||tag==123||tag==124){
        float frame=(1.-uv.y)*4.,edge=min(uv.x,1.-uv.x);
        if(abs(edge-.074)<.037&&abs(fract(frame*8.)-.5)<.22)discard;
        vec2 loc=(vec2(fract(frame),1.-uv.x)-.5)/vec2(.94,.666)+.5;
        vec2 tile=vec2(mod(floor(frame),2.),floor(frame*.5));
        c=vec3(.035,.025,.02);
        if(all(lessThan(abs(loc-.5),vec2(.5))))
            c=texture(positives,(tile+loc+vec2(0.,tag>=123?2.:0.))*vec2(.5,.25)).rgb*(tag==120||tag==124 ? .72 : mix(.18,1.,lightTable));
    }
    if(tag==13||tag==14){
        float ripple=sin(P.x*83.+time*4.)*sin(P.y*71.-time*3.);
        c=mix(vec3(.055,.13,.16),vec3(.26,.46,.50),.52+.12*ripple);
        c+=vec3(.18,.28,.32)*pow(max(0.,1.-abs(dot(n,normalize(view)))),2.)*.5;
        if(tag==14)c+=vec3(.12,.22,.25)*wash*(.5+.5*sin(P.x*120.+P.y*90.+time*8.));
    }
    if(tag==13||tag==14)c=mix(c,c*vec3(1.6,.46,.43)+vec3(.12,.0,.0),safe);
    if(tag==49){
        c=mix(vec3(.08,.025,.012),vec3(.25,.12,.055),.55+.1*sin(time*9.+P.z*40.));
    }
    if(tag==7){
        float scan=1.-.036*cos(uv.y*2412.74)*(1.-smoothstep(.001,.003,fwidth(uv.y)));
        c=vec3(.055,.083,.13)+texture(crt,vec2(uv.x,1.-uv.y)).rrr*vec3(.78,.84,.87)*scan;
    }
    float sheen=pow(max(0.,dot(n,normalize(vec3(-.3,.25,.8)))),14.)*(1.-indoors);
    c+=vec3(.28,.34,.47)*sheen*(.075+.075*(1.-ao));
    // Soft pools of light around the glass and the porch fixture.
    c+=vec3(1.,.59,.23)*.15*exp(-sq((P-vec3(1.05,-2.87,2.39))*vec3(2.3,3.,3.)));
    c+=vec3(.96,.44,.12)*.09*exp(-sq((P-vec3(-1.61,-2.63,1.45))*vec3(.75,3.,1.5)));
    float dist=length(view);
    c=mix(c,vec3(.30,.35,.51),min(.38,(1.-exp(-max(0.,dist-1.7)*.058))*(1.-.82*indoors)));
    c=mix(c,vec3(.44,.43,.62),min(.23,sq(view)*.0007));
    if(tag==5){
        float edge=max(max(-P.x-4.6,P.x-4.8+.28*P.y),-P.y-12.);
        c=mix(c,forestFloor(P.xy,dist),smoothstep(-1.1,.45,edge+.18*sin(P.x*4.+P.y*3.)));
    }
    pixel=vec4(grade(c),1);
}`
const pineVS=common+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 detail;
out vec3 P;
out vec2 uv;
flat out float shade;
void main(){
    P=position;
    uv=detail.xy;shade=detail.z;
    if(shade>0.)P.z+=uv.x*(.016*sin(time*1.6+P.x*.73+P.y)+.008*sin(time*3.2+P.y*2.));
    vec3 p=P-eye;
    float z=dot(p,forward);
    gl_Position=vec4(vec2(dot(p,right),dot(p,up))/span,1.001*z-.049,z);
}`
const pineFS=common+film+`
in vec3 P;
in vec2 uv;
flat in float shade;
uniform sampler2D needles,noiseMap;
`+pineFloor+`
out vec4 pixel;
void main(){
    vec3 c;
    float d=length(P-eye);
    if(shade>0.){
        vec4 spray=texture(needles,uv);
        if(spray.a<.34)discard;
        float light=(.38+.95*spray.r)*shade*(.55+.65*uv.x);
        c=vec3(.054,.11,.10)*light+vec3(.019,.025,.046);
    }else if(shade< -1.5){
        float bark=texture(noiseMap,uv*vec2(.35,1.8)).r;
        c=vec3(.062,.048,.044)*(.45+bark+.34*cos(uv.x*6.28));
    }else{
        pixel=vec4(grade(forestFloor(P.xy,d)),1.);
        return;
    }
    // Cool light filtering through wet branches; heavier mist in the hollows.
    float fog=1.-exp(-max(d-2.,0.)*.048);
    c=mix(c,vec3(.235,.261,.395),fog*(.94-.36*smoothstep(1.,9.,P.z)));
    c+=vec3(.11,.053,.018)*exp(-.065*dot(P-vec3(1.,-3.,2.),P-vec3(1.,-3.,2.)));
    pixel=vec4(grade(c),1.);
}`
const rainVS=common+`
layout(location=0) in vec3 base;
layout(location=1) in vec2 corner;
layout(location=2) in vec3 params;
out vec3 worldP;
out vec2 streakUV;
void main(){
    float len=params.x, speed=params.y, width=params.z;
    float fall=mod(base.z-time*(8.2+speed*7.5),9.2);
    float z=fall+len*corner.y;
    vec3 p=vec3(base.x+z*.055,base.y+z*.018,z);
    p.x=eye.x+mod(p.x-eye.x+9.,18.)-9.;
    p.y=eye.y+mod(p.y-eye.y+9.,18.)-9.;
    worldP=p;
    vec3 q=p-eye;
    float depth=dot(q,forward);
    q+=right*corner.x*width;
    bool inside=abs(p.x)<3.6&&abs(p.y)<2.82&&p.z<5.06;
    bool porch=abs(p.x-1.05)<.62&&p.y< -2.72&&p.y> -3.42&&p.z<2.64;
    if(inside||porch||depth<.35){gl_Position=vec4(2.,2.,2.,1.);return;}
    streakUV=vec2(corner.x,corner.y);
    gl_Position=vec4(vec2(dot(q,right),dot(q,up))/span,1.001*depth-.049,depth);
}`
const rainFS=common+`
in vec3 worldP;
in vec2 streakUV;
out vec4 pixel;
void main(){
    float side=1.-abs(streakUV.x);
    float taper=smoothstep(0.,.1,streakUV.y)*pow(1.-streakUV.y,1.35);
    float a=pow(side,1.5)*taper;
    vec3 d1=worldP-vec3(1.05,-3.08,2.32);
    float porch=exp(-dot(d1,d1)*.33);
    vec3 d2=worldP-vec3(-1.7,-3.0,1.57);
    float wall=exp(-dot(d2,d2)*.3)*.72;
    vec3 d3=(worldP-vec3(0.,-2.8,1.7))*vec3(.55,.8,.9);
    float win=exp(-dot(d3,d3)*.5)*.32;
    float warm=clamp(porch+wall+win,0.,1.);
    float dist=length(worldP-eye);
    float fade=(1.-smoothstep(7.,12.,dist))*smoothstep(.35,1.25,dist);
    vec3 tint=mix(vec3(.48,.58,.86),vec3(1.,.78,.52),warm);
    float alpha=a*fade*(.30+warm*.85);
    pixel=vec4(tint*alpha,alpha);
}`
const birdVS=common+`
layout(location=0) in vec3 birdPosition;
layout(location=1) in vec3 birdVelocity;
layout(location=2) in float phase;
uniform float sinceBoom;
out float headingAngle,wingFlap,birdAlpha;
void main(){
    vec3 p=birdPosition-eye,velocity=birdVelocity;
    float visibility=1.;
    if(sinceBoom>=0.){
        // Neighbours bank together, then fan out and recede into the mist.
        vec3 seed=fract(phase*vec3(.317,.673,.193));
        float t=max(0.,sinceBoom-.32*seed.x);
        float turn=tanh((birdPosition.x+4.)*.55+seed.y-.5);
        vec3 escape=vec3(turn*10.+(seed.x-.5)*5.,6.+6.*seed.y,1.+5.*seed.z);
        float bank=1.-exp(-5.*t);
        p+=velocity*(sinceBoom-t)+velocity*(bank*.2)+escape*(t-bank*.2);
        velocity=mix(velocity,escape,bank);
        visibility=1.-smoothstep(1.2+seed.y,3.5+seed.z,t);
    }
    float depth=dot(p,forward);
    vec3 direction=normalize(velocity);
    vec2 heading=vec2(dot(direction,right),dot(direction,up));
    headingAngle=length(heading)>.0001?atan(heading.y,heading.x):0.;
    wingFlap=.30+.70*abs(sin(time*8.+phase));
    birdAlpha=(.72+.28*fract(phase*.73))*visibility;
    float size=.035+.030*fract(phase*.37);
    gl_PointSize=clamp(size*resolution.y/(span.y*max(.1,depth)),1.,12.);
    gl_Position=vec4(vec2(dot(p,right),dot(p,up))/span,1.001*depth-.049,depth);
    if(depth<.1){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;}
}`
const birdFS=`#version 300 es
precision highp float;
in float headingAngle,wingFlap,birdAlpha;
out vec4 pixel;
void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float c=cos(headingAngle),s=sin(headingAngle);
    p=mat2(c,-s,s,c)*p;
    p.y/=max(.2,wingFlap);
    float wing=1.-smoothstep(.10,.26,abs(p.y-abs(p.x)*.52));
    wing*=1.-smoothstep(.72,1.,abs(p.x));
    float body=1.-smoothstep(.12,.32,length(p*vec2(1.7,1.)));
    float alpha=max(wing,body)*birdAlpha;
    if(alpha<.02)discard;
    pixel=vec4(vec3(.025,.03,.05),alpha*.86);
}`
const postVS=`#version 300 es
out vec2 uv;
void main(){
    vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
    uv=p*.5+.5;gl_Position=vec4(p,0.,1.);
}`
const postFS=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D sceneTex;
uniform vec2 resolution;
uniform float wash;
uniform float optic;
out vec4 pixel;
void main(){
    vec3 c=texture(sceneTex,uv).rgb,glow=vec3(0.);
    vec2 px=1./resolution;
    for(int i=0;i<18;i++){
        float a=float(i)*2.399963,r=2.2+sqrt(float(i))*1.13;
        vec3 s=texture(sceneTex,uv+vec2(cos(a),sin(a))*r*px).rgb;
        glow+=max(s-.49,0.);
    }
    glow/=18.;
    c+=glow*vec3(1.,.84,.68)*.62;
    c=mix(c,vec3(.29,.34,.49),.032);
    c=mix(c,vec3(.16,.28,.30),wash*.06);
    vec2 q=uv-.5;q.x*=resolution.x/resolution.y;
    float left=length(q+vec2(.16,0.)),right=length(q-vec2(.16,0.));
    float mask=max(1.-smoothstep(.34,.38,left),1.-smoothstep(.34,.38,right));
    c*=mix(1.,mask,optic);
    c=mix(c,c*vec3(.93,1.02,.96),optic*.3);
    pixel=vec4(c,1.);
}`
export function program(gl,vs,fs){
    const p=gl.createProgram()
    for(const [kind,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
        const sh=gl.createShader(kind)
        gl.shaderSource(sh,code);gl.compileShader(sh)
        if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
        gl.attachShader(p,sh)
    }
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
    return p
}
export async function image(name){
    const im=new Image()
    im.src='assets/'+name
    await im.decode()
    return im
}
export function texture(gl,unit,im,wrap=gl.CLAMP_TO_EDGE){
    const t=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,t)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    const update=(source=im)=>{
        gl.activeTexture(gl.TEXTURE0+unit)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
        gl.generateMipmap(gl.TEXTURE_2D)
    }
    update()
    return update
}
export function vectors(yaw,pitch){
    const x=Math.sin(yaw), y=Math.cos(yaw), z=Math.sin(pitch),k=Math.cos(pitch)
    return {forward:[x*k,y*k,z],right:[y,-x,0],up:[-z*x,-z*y,k]}
}
function grass(){
    const buff=new ArrayBuffer(16*3*48000),dv=new DataView(buff)
    let seed=1934,index=0
    const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    for(let j=0;j<48000;j++){
        const x=r()*12-5,y=r()*13-12
        if(y>-2.68&&Math.abs(x)<3.59)continue
        const path=Math.abs(x-(1.05+.4*(-y-3.85)+.39*Math.sin((-y-3.85)*1.15)))
        const z=ground(x,y)
        if(z< -1.6|| (y> -3.8&&Math.abs(x-1)<1.1))continue
        const h=(.048+r()*.23)*Math.min(1,path*1.1)*(.79+.28*Math.cos(4*x+2*y))
        if(path<.35&&Math.abs(y+3.922-Math.round((y+3.922)/.58)*.58)<.242)continue
        const c=55+r()*110, dx=(r()-.8)*h,dy=(r()-.5)*h
        for(let i=0;i<3;i++){
            const k=index++*16,tip=i===2
            dv.setInt16(k,(x+(tip?dx:i?.017:-.017))*2048,true)
            dv.setInt16(k+2,(y+(tip?dy:0))*2048,true)
            dv.setInt16(k+4,(z+(tip?h:-.026))*2048,true)
            // Upward normals keep double-sided grass lighting stable at grazing angles.
            dv.setInt8(k+7,0);dv.setInt8(k+8,127);dv.setUint8(k+9,tip?252:120)
            dv.setUint8(k+10,c);dv.setUint8(k+11,c*.81);dv.setUint8(k+12,c*.39)
        }
    }
    return new Uint8Array(buff,0,index*16)
}
export function ground(x,y){
    return -.223+.039*Math.sin(x*1.4+y*.63)+.045*Math.cos(x*.53-y*1.13)-.56*Math.max(0,y-3.35)**2-.39*Math.max(0,x-4.8+.28*y)**2-.26*Math.max(0,-x-4.6)**2-.026*Math.max(0,-y-5)**1.44
}
// Original CPU boids; behavioral reference: techcentaur/Starling-Simulation (MIT).
function starlingFlock(count=4096){
    const positions=new Float32Array(count*3),velocities=new Float32Array(count*3)
    const accelerations=new Float32Array(count*3),phases=new Float32Array(count)
    let seed=41983
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    const center=t=>[-4+Math.sin(t*.07)*2,35+Math.sin(t*.11)*1.2,7+Math.sin(t*.09)*1.5]
    for(let i=0;i<count;i++){
        let x,y,z,l
        do{x=random()*2-1;y=random()*2-1;z=random()*2-1;l=x*x+y*y+z*z}while(l>1)
        const k=i*3
        positions.set([-4+x*4.5,35+y*2.4,7+z*3],k)
        velocities.set([1.2+random()*.6,(random()-.5)*.5,(random()-.5)*.5],k)
        phases[i]=random()*100
    }
    const grid=new Map(),cellSize=1.1
    const key=(x,y,z)=>(x+64)*16384+(y+64)*128+z+64
    function update(dt,t){
        if(dt<=0)return
        dt=Math.min(dt,.05)
        const c=center(t)
        grid.clear()
        for(let i=0;i<count;i++){
            const k=i*3,x=Math.floor(positions[k]/cellSize),y=Math.floor(positions[k+1]/cellSize),z=Math.floor(positions[k+2]/cellSize)
            const id=key(x,y,z),cell=grid.get(id)
            if(cell)cell.push(i);else grid.set(id,[i])
        }
        for(let i=0;i<count;i++){
            const k=i*3,px=positions[k],py=positions[k+1],pz=positions[k+2]
            const vx=velocities[k],vy=velocities[k+1],vz=velocities[k+2]
            const ix=Math.floor(px/cellSize),iy=Math.floor(py/cellSize),iz=Math.floor(pz/cellSize)
            let sx=0,sy=0,sz=0,hx=0,hy=0,hz=0,qx=0,qy=0,qz=0,neighbors=0
            for(let ox=-1;ox<=1;ox++)for(let oy=-1;oy<=1;oy++)for(let oz=-1;oz<=1;oz++){
                const cell=grid.get(key(ix+ox,iy+oy,iz+oz))
                if(!cell)continue
                for(const j of cell){
                    if(j===i)continue
                    const n=j*3,dx=positions[n]-px,dy=positions[n+1]-py,dz=positions[n+2]-pz,d2=dx*dx+dy*dy+dz*dz
                    if(d2>cellSize*cellSize||d2<.0001)continue
                    if(d2<.36){
                        const force=Math.min(8,(.36-d2)/Math.max(d2,.02))*1.4
                        sx-=dx*force;sy-=dy*force;sz-=dz*force
                    }
                    hx+=velocities[n];hy+=velocities[n+1];hz+=velocities[n+2]
                    qx+=positions[n];qy+=positions[n+1];qz+=positions[n+2]
                    neighbors++
                }
            }
            let fx=sx,fy=sy,fz=sz
            if(neighbors){
                fx+=(hx/neighbors-vx)*.42;fy+=(hy/neighbors-vy)*.42;fz+=(hz/neighbors-vz)*.42
                fx+=(qx/neighbors-px)*.14;fy+=(qy/neighbors-py)*.14;fz+=(qz/neighbors-pz)*.14
            }
            fx+=(c[0]-px)*.025;fy+=(c[1]-py)*.025;fz+=(c[2]-pz)*.025
            const cruiseX=1.25+.35*Math.sin(t*.13),cruiseY=.18*Math.sin(t*.17),cruiseZ=.28*Math.cos(t*.11)
            fx+=(cruiseX-vx)*.08;fy+=(cruiseY-vy)*.08;fz+=(cruiseZ-vz)*.08
            const rx=(px-c[0])/5.5,ry=(py-c[1])/3.2,rz=(pz-c[2])/3.8,r2=rx*rx+ry*ry+rz*rz
            if(r2>.55){
                const force=(r2-.55)*4
                fx-=rx/5.5*force;fy-=ry/3.2*force;fz-=rz/3.8*force
            }
            const force=Math.hypot(fx,fy,fz)
            if(force>8){const scale=8/force;fx*=scale;fy*=scale;fz*=scale}
            accelerations[k]=fx;accelerations[k+1]=fy;accelerations[k+2]=fz
        }
        for(let i=0;i<count;i++){
            const k=i*3
            let vx=velocities[k]+accelerations[k]*dt,vy=velocities[k+1]+accelerations[k+1]*dt,vz=velocities[k+2]+accelerations[k+2]*dt
            const speed=Math.hypot(vx,vy,vz)
            if(speed>.0001){
                const scale=Math.max(1,Math.min(2.8,speed))/speed
                vx*=scale;vy*=scale;vz*=scale
            }else{vx=1;vy=vz=0}
            velocities[k]=vx;velocities[k+1]=vy;velocities[k+2]=vz
            positions[k]+=vx*dt;positions[k+1]+=vy*dt;positions[k+2]+=vz*dt
        }
    }
    return {positions,velocities,phases,update,count}
}
export async function world(gl,screen,note){
    const [bundle,sky,papers,chart,slides,hikingSlides,phone,storyDesk1,storyDesk2,storyPostit]=await Promise.all([fetch('assets/station.bin?v=23').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),image('valley.webp'),image('paper.webp?v=14'),image('west-fells.webp?v=3'),image('positives.webp?v=5'),image('hiking-positives.webp'),image('phone.png'),image('story-desk1.webp'),image('story-desk2.webp'),image('story-postit.webp?v=2')])
    const counts=new Uint32Array(bundle,0,6),bytes=new Uint8Array(bundle,24)
    if(counts.reduce((a,b)=>a+b)*16!==bytes.length)throw Error('Incomplete station mesh')
    const sizes=Object.fromEntries(['shell','garden','room','door','chair','monitor'].map((name,i)=>[name,counts[i]]))
    const glass=new DataView(bundle,bundle.byteLength-sizes.monitor*16)
    // Reproject the packed CRT triangles through the active camera for mouse picking.
    const projected=new Float32Array(sizes.monitor*5)
    function project(camera){
        const {forward,right,up}=vectors(camera.yaw,camera.pitch)
        const h=gl.canvas.height,w=gl.canvas.width
        for(let i=0;i<sizes.monitor;i++){
            const p=j=>glass.getInt16(i*16+2*j,true)/2048-camera.pos[j]
            const x=p(0),y=p(1),z=p(2),dot=v=>x*v[0]+y*v[1]+z*v[2]
            const inv=1/dot(forward),scale=.5*inv/camera.fov
            projected.set([.5+dot(right)*scale*h/w,.5-dot(up)*scale,inv,
                glass.getUint8(i*16+14)/255*inv,(1-glass.getUint8(i*16+15)/255)*inv],i*5)
        }
    }
    function pick(e){
        const x=e.clientX/innerWidth,y=e.clientY/innerHeight,v=projected
        for(let i=0;i<v.length;i+=15){
            const a=v[i+5]-v[i],b=v[i+6]-v[i+1],c=v[i+10]-v[i],d=v[i+11]-v[i+1]
            const u=x-v[i],w=y-v[i+1],det=a*d-b*c
            if(!det)continue
            const s=(u*d-w*c)/det,t=(w*a-u*b)/det
            if(s<0||t<0||s+t>1)continue
            const coord=j=>(1-s-t)*v[i+j]+s*v[i+j+5]+t*v[i+j+10]
            return [512*coord(3)/coord(2),384*coord(4)/coord(2)]
        }
    }
    const back=program(gl,skyVS,skyFS),model=program(gl,worldVS,worldFS),wet=program(gl,rainVS,rainFS),birdProgram=program(gl,birdVS,birdFS),post=program(gl,postVS,postFS)
    const darkSky=await image('valley-dark.webp')
    let dark=note.dark
    const refreshSky=texture(gl,0,dark?darkSky:sky,gl.MIRRORED_REPEAT)
    texture(gl,1,papers)
    const refresh=texture(gl,2,screen)
    const noise=document.createElement('canvas');noise.width=noise.height=256
    const ctx=noise.getContext('2d'),bits=ctx.createImageData(256,256)
    for(let i=0;i<bits.data.length;i+=4){bits.data[i]=Math.random()*255;bits.data[i+3]=255}
    ctx.putImageData(bits,0,0);texture(gl,3,noise,gl.REPEAT)
    texture(gl,4,await image('wall-art.webp?v=5'))
    const wallArtTexture=gl.getParameter(gl.TEXTURE_BINDING_2D)
    texture(gl,5,chart)
    const filmAtlas=document.createElement('canvas');filmAtlas.width=slides.width;filmAtlas.height=slides.height*2
    const filmContext=filmAtlas.getContext('2d')
    filmContext.drawImage(slides,0,0)
    filmContext.drawImage(hikingSlides,0,slides.height)
    texture(gl,6,filmAtlas)
    texture(gl,7,phone)
    const refreshPad=texture(gl,8,note.pad),refreshNote=texture(gl,13,note.paper)
    const reportAtlas=document.createElement('canvas');reportAtlas.width=2048;reportAtlas.height=1448
    const reportCtx=reportAtlas.getContext('2d'),refreshReport=texture(gl,14,reportAtlas)
    const refreshReports=()=>{
        reportCtx.clearRect(0,0,2048,1448)
        reportCtx.drawImage(note.report,0,0);reportCtx.drawImage(note.grahamReport,1024,0)
        refreshReport()
    }
    refreshReports()
    texture(gl,15,note.signal)
    texture(gl,9,storyDesk1)
    texture(gl,10,storyDesk2)
    texture(gl,11,storyPostit)
    const forest=program(gl,pineVS,pineFS),pineVAO=gl.createVertexArray()
    const {spray,data}=woodland(ground),pineCount=data.length/6
    texture(gl,12,spray)
    gl.useProgram(forest)
    gl.uniform1i(gl.getUniformLocation(forest,'needles'),12)
    gl.uniform1i(gl.getUniformLocation(forest,'noiseMap'),3)
    gl.bindVertexArray(pineVAO)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
    for(let i=0;i<2;i++){
        gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)
    }
    const vao=gl.createVertexArray();gl.bindVertexArray(vao)
    const blades=grass()
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,bytes.byteLength+blades.length,gl.STATIC_DRAW)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,new Uint8Array(bytes));gl.bufferSubData(gl.ARRAY_BUFFER,bytes.byteLength,blades)
    sizes.grass=blades.length/16
    ;[[3,gl.SHORT,false,0],[3,gl.BYTE,true,6],[1,gl.UNSIGNED_BYTE,true,9],[4,gl.UNSIGNED_BYTE,false,10],[2,gl.UNSIGNED_BYTE,true,14]].forEach(([n,t,norm,k],i)=>{
        gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,t,norm,16,k)
    })
    gl.useProgram(model)
    gl.uniform1i(gl.getUniformLocation(model,'evidenceMap'),13)
    gl.uniform1i(gl.getUniformLocation(model,'reportMap'),14)
    gl.uniform1i(gl.getUniformLocation(model,'signalMap'),15)
    for(const [unit,key] of ['landscape','atlas','crt','noiseMap','wallArt','surveyMap','positives','phoneMap','notebookMap','storyDesk1','storyDesk2','storyPostit'].entries())if(key)gl.uniform1i(gl.getUniformLocation(model,key),unit)
    gl.useProgram(back)
    gl.uniform1i(gl.getUniformLocation(back,'landscape'),0)

    // Rain: six vertices per streak, advected in the shader and wrapped around the viewer.
    const drops=3600,rainData=new Float32Array(drops*6*8)
    let seed=7751
    const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    const corners=[[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]
    for(let i=0;i<drops;i++){
        const x=rnd()*18,y=rnd()*18,z=rnd()*9.2,len=.26+rnd()*.5,speed=rnd(),width=.007+rnd()*.009
        for(let j=0;j<6;j++){
            const k=(i*6+j)*8
            rainData[k]=x;rainData[k+1]=y;rainData[k+2]=z
            rainData[k+3]=corners[j][0];rainData[k+4]=corners[j][1]
            rainData[k+5]=len;rainData[k+6]=speed;rainData[k+7]=width
        }
    }
    const rainVAO=gl.createVertexArray();gl.bindVertexArray(rainVAO)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,rainData,gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0)
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,32,12)
    gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,3,gl.FLOAT,false,32,20)
    const flock=starlingFlock(),birdVAO=gl.createVertexArray()
    gl.bindVertexArray(birdVAO)
    const birdPositionBuffer=gl.createBuffer(),birdVelocityBuffer=gl.createBuffer(),birdPhaseBuffer=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,birdPositionBuffer);gl.bufferData(gl.ARRAY_BUFFER,flock.positions,gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0)
    gl.bindBuffer(gl.ARRAY_BUFFER,birdVelocityBuffer);gl.bufferData(gl.ARRAY_BUFFER,flock.velocities,gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0)
    gl.bindBuffer(gl.ARRAY_BUFFER,birdPhaseBuffer);gl.bufferData(gl.ARRAY_BUFFER,flock.phases,gl.STATIC_DRAW)
    gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,1,gl.FLOAT,false,0,0)
    const postVAO=gl.createVertexArray()
    gl.bindVertexArray(null)

    // Off-screen HDR-ish target (8-bit linear-ish), multisampled, then filmic post pass.
    let target=null
    function dropTarget(t){
        if(!t)return
        gl.deleteFramebuffer(t.fbo);gl.deleteTexture(t.tex);gl.deleteRenderbuffer(t.depth)
        if(t.msFbo){gl.deleteFramebuffer(t.msFbo);gl.deleteRenderbuffer(t.msColor);gl.deleteRenderbuffer(t.msDepth)}
    }
    function createTarget(w,h){
        // Keep the resolve texture on its own unit so it never aliases the CRT texture (unit 2).
        gl.activeTexture(gl.TEXTURE0+4)
        const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
        const fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
        const depth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,depth)
        gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
        const single=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE
        const t={w,h,tex,fbo,depth,single,msFbo:null}
        const samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES)|0)
        if(single&&samples>1){
            const msFbo=gl.createFramebuffer(),msColor=gl.createRenderbuffer(),msDepth=gl.createRenderbuffer()
            gl.bindRenderbuffer(gl.RENDERBUFFER,msColor);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,gl.RGBA8,w,h)
            gl.bindRenderbuffer(gl.RENDERBUFFER,msDepth);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,gl.DEPTH_COMPONENT24,w,h)
            gl.bindFramebuffer(gl.FRAMEBUFFER,msFbo)
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,msColor)
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,msDepth)
            if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE)t.msFbo=msFbo,t.msColor=msColor,t.msDepth=msDepth
            else{gl.deleteFramebuffer(msFbo);gl.deleteRenderbuffer(msColor);gl.deleteRenderbuffer(msDepth)}
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER,null)
        return t
    }
    const epoch=performance.now()
    let flockTime=null
    function draw(camera,door,seated,topLight=1,state={}){
        const {deskLight=1,cabinetLight=0,pullLight=0,photoHeld=0,phoneHeld=0,optic=0,tap=0,water=0,wash=0,coffee=1,machineCoffee=1,coffeeStream=0,custardCreams=1,aloeLift=0,keyCollected=0,filmsPlaced=0,hikingPlaced=0,goldfinchMoved=0,storageA=null,storageB=null}=state
        if(seated)project(camera)
        const w=gl.canvas.width,h=gl.canvas.height,time=(performance.now()-epoch)*.001
        if(flockTime===null)flockTime=time
        const flockDt=Math.max(0,time-flockTime)
        flockTime=time
        const sinceBoom=note.secondsSinceBoom
        if(flockDt>0&&sinceBoom<0){
            flock.update(flockDt,time)
            gl.bindBuffer(gl.ARRAY_BUFFER,birdPositionBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,flock.positions)
            gl.bindBuffer(gl.ARRAY_BUFFER,birdVelocityBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,flock.velocities)
        }
        if(!target||target.w!==w||target.h!==h){dropTarget(target);target=createTarget(w,h)}
        gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,wallArtTexture)
        gl.bindFramebuffer(gl.FRAMEBUFFER,target.msFbo||target.fbo)
        gl.viewport(0,0,w,h)
        gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE)
        gl.depthMask(true)
        gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
        gl.bindVertexArray(vao)
        const {pos,yaw,pitch,fov}=camera
        const basis={eye:pos,...vectors(yaw,pitch)}
        for(const p of [back,model,forest]){
            gl.useProgram(p)
            for(const [key,v] of Object.entries(basis))gl.uniform3fv(gl.getUniformLocation(p,key),v)
            gl.uniform2f(gl.getUniformLocation(p,'span'),fov*w/h,fov)
            gl.uniform2f(gl.getUniformLocation(p,'resolution'),w,h)
            gl.uniform1f(gl.getUniformLocation(p,'time'),time)
            if(p===forest){
                gl.bindVertexArray(pineVAO)
                gl.drawArrays(gl.TRIANGLES,0,pineCount)
                continue
            }
            if(p===back){
                gl.uniform1f(gl.getUniformLocation(p,'rainLevel'),state.rainLevel)
                gl.uniform1f(gl.getUniformLocation(p,'flash'),note.flash)
                gl.uniform1f(gl.getUniformLocation(p,'replyFlash'),note.replyFlash??0)
                gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,0,3)
                if(sinceBoom<5){
                    gl.useProgram(birdProgram)
                    for(const [key,v] of Object.entries(basis))gl.uniform3fv(gl.getUniformLocation(birdProgram,key),v)
                    gl.uniform2f(gl.getUniformLocation(birdProgram,'span'),fov*w/h,fov)
                    gl.uniform2f(gl.getUniformLocation(birdProgram,'resolution'),w,h)
                    gl.uniform1f(gl.getUniformLocation(birdProgram,'time'),time)
                    gl.uniform1f(gl.getUniformLocation(birdProgram,'sinceBoom'),sinceBoom)
                    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
                    gl.bindVertexArray(birdVAO);gl.drawArrays(gl.POINTS,0,flock.count)
                    gl.bindVertexArray(vao);gl.disable(gl.BLEND)
                }
                gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
                continue
            }
            gl.uniform1f(gl.getUniformLocation(p,'topLight'),topLight)
            gl.uniform1f(gl.getUniformLocation(p,'deskLight'),deskLight)
            gl.uniform1f(gl.getUniformLocation(p,'cabinetLight'),cabinetLight)
            gl.uniform1f(gl.getUniformLocation(p,'pullLight'),pullLight)
            gl.uniform1f(gl.getUniformLocation(p,'lightTable'),state.lightTable)
            gl.uniform1f(gl.getUniformLocation(p,'safelights'),state.safelights)
            gl.uniform1f(gl.getUniformLocation(p,'inscription'),state.inscription)
            gl.uniform1i(gl.getUniformLocation(p,'wallStage'),state.wallStage)
            gl.uniform1f(gl.getUniformLocation(p,'photoHeld'),photoHeld)
            gl.uniform1f(gl.getUniformLocation(p,'phoneHeld'),phoneHeld)
            gl.uniform1f(gl.getUniformLocation(p,'optic'),optic)
            gl.uniform1f(gl.getUniformLocation(p,'tap'),tap)
            gl.uniform1f(gl.getUniformLocation(p,'water'),water)
            gl.uniform1f(gl.getUniformLocation(p,'wash'),wash)
            gl.uniform1f(gl.getUniformLocation(p,'coffee'),coffee)
            gl.uniform1f(gl.getUniformLocation(p,'machineCoffee'),machineCoffee)
            gl.uniform1f(gl.getUniformLocation(p,'coffeeStream'),coffeeStream)
            gl.uniform1f(gl.getUniformLocation(p,'custardCreams'),custardCreams)
            gl.uniform1f(gl.getUniformLocation(p,'aloeLift'),aloeLift)
            gl.uniform1f(gl.getUniformLocation(p,'keyCollected'),keyCollected)
            gl.uniform1f(gl.getUniformLocation(p,'filmsPlaced'),filmsPlaced)
            gl.uniform1f(gl.getUniformLocation(p,'hikingPlaced'),hikingPlaced)
            gl.uniform1f(gl.getUniformLocation(p,'goldfinchMoved'),goldfinchMoved)
            gl.uniform4iv(gl.getUniformLocation(p,'evidenceVisible'),note.visible)
            gl.uniform2fv(gl.getUniformLocation(p,'grahamEvidence'),note.grahamVisible)
            if(storageA)gl.uniform4fv(gl.getUniformLocation(p,'storageA[0]'),storageA)
            if(storageB)gl.uniform4fv(gl.getUniformLocation(p,'storageB[0]'),storageB)
            gl.uniform1f(gl.getUniformLocation(p,'door'),door)
            let first=0,group=0
            for(const [name,count] of Object.entries(sizes)){
                gl.uniform1i(gl.getUniformLocation(p,'group'),group)
                gl.drawArrays(gl.TRIANGLES,first,count)
                first+=count;group++
            }
        }
        // Rain streaks: additive, depth-tested against the building.
        gl.useProgram(wet)
        for(const [key,v] of Object.entries(basis))gl.uniform3fv(gl.getUniformLocation(wet,key),v)
        gl.uniform2f(gl.getUniformLocation(wet,'span'),fov*w/h,fov)
        gl.uniform2f(gl.getUniformLocation(wet,'resolution'),w,h)
        gl.uniform1f(gl.getUniformLocation(wet,'time'),time)
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false)
        gl.bindVertexArray(rainVAO);gl.drawArrays(gl.TRIANGLES,0,Math.floor(drops*state.rainLevel)*6)
        gl.disable(gl.BLEND);gl.depthMask(true)
        // Resolve and grade into the canvas.
        if(target.msFbo){
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target.msFbo)
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,target.fbo)
            gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST)
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER,null)
        gl.viewport(0,0,w,h)
        gl.disable(gl.DEPTH_TEST)
        gl.useProgram(post)
        gl.activeTexture(gl.TEXTURE0+4);gl.bindTexture(gl.TEXTURE_2D,target.tex)
        gl.uniform1i(gl.getUniformLocation(post,'sceneTex'),4)
        gl.uniform2f(gl.getUniformLocation(post,'resolution'),w,h)
        gl.uniform1f(gl.getUniformLocation(post,'wash'),wash)
        gl.uniform1f(gl.getUniformLocation(post,'optic'),optic)
        gl.bindVertexArray(postVAO);gl.drawArrays(gl.TRIANGLES,0,3)
        gl.bindVertexArray(null)
    }
    return {draw,refresh,pick,refreshPaper(){
        refreshPad();refreshNote();refreshReports()
        if(!dark&&note.dark){dark=true;refreshSky(darkSky)}
    }}
}
