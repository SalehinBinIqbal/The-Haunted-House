export const VERT = `#version 300 es
out vec2 p;
void main(){ vec2 v = vec2((gl_VertexID<<1)&2, gl_VertexID&2); p = vec2(v.x, 1.-v.y); gl_Position = vec4(v*2.-1.,0.,1.); }`;

export const FRAG = `#version 300 es
precision highp float;
in vec2 p; out vec4 o;
uniform sampler2D uA, uB, uDepth, uFig;
uniform float uTime, uZoom, uGain, uGamma, uSat, uAmbient, uPower, uRadius, uFlash, uRain, uMist,
  uBlood, uHelp, uFigAlpha, uFigDepth, uChroma, uFade, uGlow;
uniform vec2 uSway, uShake, uLight;
uniform vec3 uTint, uCrimson;
uniform vec4 uFigRect, uFigClip, uGlowRect;
const vec2 ASP = vec2(1.7778, 1.);
const float AMP = .045, FOCUS = .35;

float hash(vec2 q){ q = fract(q*vec2(123.34,456.21)); q += dot(q,q+45.32); return fract(q.x*q.y); }
float noise(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 q){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*noise(q); q=q*2.03+7.1; a*=.5; } return s; }
float dep(vec2 u){ return texture(uDepth,u).r; }
float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
bool inside(vec2 u, vec4 r){ return u.x>r.x && u.y>r.y && u.x<r.x+r.z && u.y<r.y+r.w; }

bool onFront(vec2 P){ return P.x>540. && P.x<1105. && P.y>mix(490.,498.,(P.x-540.)/565.) && P.y<mix(641.,669.,(P.x-540.)/565.); }
// The tub brims over: streams down its tiled front, then a pool spreading across the floor.
// Works in photo pixels; the front runs from (540,491)-(1105,499) down to (540,640)-(1105,668).
float overflow(vec2 P){
  float k = clamp((P.x-540.)/565.,0.,1.), top = mix(489.,497.,k), base = mix(641.,669.,k);
  float out_ = max(540.-P.x, P.x-1105.);               // distance past either end of the tub
  float x = P.x + 7.*(noise(vec2(P.y*.045,P.x*.02))-.5);
  float c = noise(vec2(x*.022,3.))*.5 + noise(vec2(x*.075,9.))*.32 + noise(vec2(x*.2,5.))*.18;
  float t = (P.y-top)/(base-top);
  float late = smoothstep(.7,1.,uBlood);               // in the end nothing stays clean
  float reach = clamp((uBlood-.18)/.5,0.,1.)*(.25+1.9*c) + late;
  float run = smoothstep(0.,.05,reach-t)*smoothstep(t*.3-.1,t*.3+.05,c+.2+late*.2)
            * smoothstep(-.03,.0,t)*smoothstep(1.02,.99,t)*smoothstep(1.,-3.,out_);
  float spread = clamp((uBlood-.45)/.55,0.,1.);
  float f = P.y-base+4.;
  vec2 e = vec2(max(out_,0.)/215., f>0. ? f/72. : f/-(out_>0. ? 26. : 5.));
  float edge = spread*(.62+.55*fbm(P*vec2(.012,.03)));
  float pool = smoothstep(edge,edge-.07,length(e))*step(.001,spread);
  return max(run,pool);
}
// Ripples on the blood: sliding down the front, slowly turning in the tub and the pool.
float ripple(vec2 P){
  return onFront(P) ? noise(vec2(P.x*.045,P.y*.014-uTime*.35))+.3*noise(vec2(P.x*.12,P.y*.03-uTime*.6))
               : noise(P*vec2(.016,.05)+uTime*vec2(.1,.16))+.25*noise(P*vec2(.04,.12)-uTime*.2);
}

// Blood and HELP: the second photo is only used to find where the red goes.
vec3 surface(vec2 u, out float wet){
  vec3 a = texture(uA,u).rgb; wet = 0.;
  if (uBlood > 0.) {
    vec3 b = texture(uB,u).rgb;
    float red = smoothstep(.04,.14,(b.r-b.g)-(a.r-a.g));
    float n = fbm(u*vec2(38.,14.));
    if (u.y > .6) wet = max(red*smoothstep(0.,.12, uBlood*4.-abs(u.x-.6)*3.6-n*.6), overflow(u*vec2(1280.,720.)));
    else if (u.y > .28 && u.x > .4 && u.x < .95) {   // HELP: written left to right
      wet = red*smoothstep(0.,.03, uHelp*.36 - (u.x-.47) + (n-.5)*.02)*step(.001,uHelp);
    } else if (u.x > .85) a = mix(a, b, smoothstep(.3,.6,uBlood));   // the page by the vent
    if (u.y>.62 && u.x>.73 && u.x<.78 && uHelp>.9) {     // the last page, floating in the tub
      float page = smoothstep(.09,.2,b.r-b.g)*step(.25,b.r);
      a = mix(a, vec3(.55,.42,.34), page*.9); wet *= 1.-page*.75;
    }
    vec3 blood = vec3(.12,.002,.004)*(.6+.35*lum(a)) * (.65+.7*n);
    if (u.y > .6) { // thick ribbons are nearly black, thin ones let some red through
      vec2 P = u*vec2(1280.,720.);
      float body = onFront(P) ? .62*noise(vec2(P.x*.085+noise(vec2(P.y*.03,P.x*.01))*.9,P.y*.007-uTime*.1))+.38*noise(vec2(P.x*.24,P.y*.016-uTime*.28))
                              : fbm(P*vec2(.02,.06)+uTime*vec2(.05,.09));
      blood *= .28+1.75*smoothstep(.22,.85,body);
      blood *= 1.-.55*float(onFront(P))*smoothstep(12.,0.,abs(P.y-mix(494.,502.,(P.x-540.)/565.)-5.)); // shadow under the lip
    }
    a = mix(a, blood, wet*.97);
  }
  return a;
}

void main(){
  vec2 s = p + uShake;
  vec2 q = (s-.5)/uZoom + .5;
  vec2 u = q;
  for (int i=0;i<4;i++) u = q + uSway*(dep(u)-FOCUS)*AMP;
  u = clamp(u,.001,.999);
  float d = dep(u), wet;
  vec3 c = surface(u,wet);
  if (uChroma > 0.) { vec2 k = (u-.5)*uChroma; c.r = texture(uA,u+k).r; c.b = texture(uA,u-k).b; }

  float g = lum(c);
  c = mix(vec3(g), c, uSat)*uTint;
  vec3 alb = pow(max(c*uGain,0.), vec3(uGamma));

  // the pane at the far end of the balcony room is the sky
  float sky = uRain*smoothstep(.07,.02,d)*smoothstep(.25,.5,g);

  float fa = 0.;
  if (uFigAlpha > 0. && inside(u,uFigRect) && inside(u,uFigClip)) {
    vec4 f = texture(uFig,(u-uFigRect.xy)/uFigRect.zw);
    fa = f.a*uFigAlpha*smoothstep(uFigDepth+.03,uFigDepth-.03,d);
    alb = mix(alb, f.rgb*f.rgb*.3, fa); sky *= 1.-fa;
  }

  // surface relief from the photo itself
  vec2 e = vec2(1.5/1280.,1.5/720.);
  float gx = lum(texture(uA,u+vec2(e.x,0.)).rgb)-lum(texture(uA,u-vec2(e.x,0.)).rgb);
  float gy = lum(texture(uA,u+vec2(0.,e.y)).rgb)-lum(texture(uA,u-vec2(0.,e.y)).rgb);
  if (wet > .01 && u.y > .6) { // thick blood hides the tiles beneath it
    vec2 P = u*vec2(1280.,720.); float h = ripple(P);
    gx = mix(gx, (ripple(P+vec2(2.,0.))-h)*1.3, wet*.9); gy = mix(gy, (ripple(P+vec2(0.,2.))-h)*1.3, wet*.9);
  }
  vec3 n = normalize(vec3(-gx*3.5,-gy*3.5,1.));
  vec2 v = (uLight-u)*ASP;
  float r = length(v);
  vec3 l = normalize(vec3(v,.42));
  float diff = max(dot(n,l),0.);

  // march towards the torch across the depth map: anything rising above the ray casts a shadow
  float shade = 1.;
  if (uPower > .01 && r < uRadius*1.3) {
    float occ = 0., jit = hash(gl_FragCoord.xy+fract(uTime))*.06;
    for (int i=1;i<=14;i++){ float t=(float(i)/14.)*.8+jit;
      float h = mix(d,1.2,t); occ = max(occ, smoothstep(.0,.09, dep(mix(u,uLight,t))-h-.035)); }
    shade = 1.-.82*occ;
  }
  float cone = smoothstep(uRadius,uRadius*.12,r);
  float ring = 1.+.1*sin(r/uRadius*15.)*smoothstep(uRadius*.9,uRadius*.3,r);
  float beam = cone*cone*ring*mix(.6,1.25,d)*shade*uPower;
  vec3 torch = vec3(1.,.9,.72)*beam*(.35+1.1*diff);
  float spec = pow(max(dot(normalize(l+vec3(0,0,1)),n),0.),42.)*beam;

  // wet highlights: only where a ripple tilts up towards the torch
  float gloss = wet*beam*.5*pow(max(dot(n,normalize(vec3(v*.5+vec2(.1,-.3),1.))),0.),110.);

  vec3 light = vec3(.55,.68,1.)*uAmbient + torch*3.2 + vec3(.75,.85,1.)*uFlash*(1.3-d*.8);
  vec3 col = alb*light + gloss*vec3(1.,.55,.48) + spec*.05*(1.-wet);

  if (uRain > 0.) {
    vec3 night = mix(vec3(.05,.07,.12), uCrimson, clamp(uCrimson.r*1.4,0.,.8));
    float clouds = fbm(u*vec2(9.,14.)+uTime*.05);
    vec3 out_ = night*(.6+clouds) + vec3(.8,.88,1.)*uFlash*(.7+clouds);
    vec2 w = vec2(u.x*240.+u.y*18., u.y*9.-uTime*7.);
    float drop = step(.86,hash(floor(w)))*smoothstep(.0,.5,fract(w.y))*smoothstep(.5,.2,abs(fract(w.x)-.5));
    col = mix(col, out_+drop*(.12+uFlash*.4), sky);
    col += alb*uCrimson*(.35+.4*d);
  }
  if (uGlow > 0. && inside(u,uGlowRect)) {
    vec2 m = (u-uGlowRect.xy)/uGlowRect.zw;
    float bar = 1.-.75*max(smoothstep(.06,.0,abs(m.x-.5)),smoothstep(.05,.0,abs(m.y-.5)));
    col += vec3(1.,.62,.22)*uGlow*bar*(1.-fa*.97);
  }
  if (uMist > 0.) {
    float m = fbm(vec2(u.x*3.-uTime*.035,u.y*5.+uTime*.01))*fbm(vec2(u.x*6.+uTime*.05,u.y*7.));
    col += vec3(.32,.38,.46)*m*uMist*smoothstep(.45,.95,u.y)*(1.+uFlash*2.);
  }
  // dust hanging in the beam
  col += vec3(1.,.9,.72)*cone*uPower*.018*(.5+fbm(u*vec2(7.,5.)+uTime*.07));

  col = col*(1.+col*.12)/(1.+col);
  col = pow(col, vec3(1./1.9));
  vec2 vg = (p-.5)*vec2(1.05,1.); col *= 1.-.85*smoothstep(.28,.78,length(vg));
  col += (hash(gl_FragCoord.xy+fract(uTime*7.)*91.)-.5)*.045;
  o = vec4(max(col,0.)*uFade,1.);
}`;
