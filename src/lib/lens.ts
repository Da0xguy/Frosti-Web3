import type { LevelThemeSpec } from '../types';
import { shot } from './surface';

/** The camera's light and colour, worked out on the graphics card. */

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 v;uniform sampler2D a;uniform vec2 px;';
const SHRINK = `${HEAD}void main(){gl_FragColor=(texture2D(a,v+px)+texture2D(a,v-px)+texture2D(a,v+vec2(px.x,-px.y))+texture2D(a,v+vec2(-px.x,px.y)))*.25;}`;
const BLUR = `${HEAD}void main(){vec4 c=texture2D(a,v)*.227;c+=(texture2D(a,v+px*1.385)+texture2D(a,v-px*1.385))*.316;c+=(texture2D(a,v+px*3.231)+texture2D(a,v-px*3.231))*.0703;gl_FragColor=c;}`;
// Light walks from each point towards the sun; anything dark in between throws a shadow through the air
const RAYS = `${HEAD}uniform vec2 sun;uniform float cut;void main(){
vec2 d=(sun-v)/22.;vec2 q=v+d*fract(sin(dot(v,vec2(127.1,311.7)))*43758.5)*.9;float sum=0.;float w=1.;
for(int i=0;i<20;i++){vec3 c=texture2D(a,q).rgb;sum+=smoothstep(cut,1.,dot(c,vec3(.3,.59,.11)))*w;w*=.94;q+=d;}
gl_FragColor=vec4(vec3(sum/12.),1.);}`;
const FINAL = `${HEAD}uniform sampler2D soft;uniform sampler2D rays;uniform vec3 sunC;uniform vec3 skyC;uniform vec3 landC;uniform vec2 sun;uniform vec2 eye;
uniform float night;uniform float room;uniform float beam;uniform float hush;uniform float pan;uniform float rush;uniform float t;
const vec3 Y=vec3(.299,.587,.114);
float lum(vec2 q){return dot(texture2D(a,q).rgb,Y);}
void main(){
vec2 off=v-.5;float rim=smoothstep(.16,.62,length(off*vec2(1.,.75)));
vec2 mv=vec2(pan*.012,0.)*rim+(v-eye)*rush*.05*smoothstep(.24,.72,length((v-eye)*vec2(1.,.8)))*smoothstep(.24,.4,v.y);
vec3 c=texture2D(a,v).rgb;
if(abs(mv.x)+abs(mv.y)>.0006){for(int i=1;i<7;i++)c+=texture2D(a,v-mv*(float(i)/6.)).rgb;c/=7.;}
vec3 s=texture2D(soft,v).rgb;float L=dot(c,Y);float S=dot(s,Y);
vec2 g=vec2(lum(v+vec2(px.x,0.))-lum(v-vec2(px.x,0.)),lum(v+vec2(0.,px.y))-lum(v-vec2(0.,px.y)));
float flat_=1.-smoothstep(.12,.4,length(g));
vec3 n=normalize(vec3(-g*3.2,1.));vec3 l=normalize(vec3((sun-v)*vec2(1.78,1.),.55));
c*=1.+clamp(dot(n,l)-l.z,-.22,.26)*flat_*.8;
c*=1.-clamp(S-L,0.,.4)*.42;
float grey=1.-smoothstep(.08,.3,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)));
float skin=smoothstep(.05,.2,c.r-c.b)*smoothstep(0.,.08,c.g-c.b)*smoothstep(.2,.5,L);
float deep=clamp(S-L+.12,0.,.3)*smoothstep(.16,.5,L);
c+=s*deep*(grey*vec3(.1,.13,.19)+skin*vec3(.42,.13,.06));
vec3 env=mix(landC,skyC,clamp(v.y*.75+n.y*.35,0.,1.));env/=max(.2,dot(env,Y));
c*=mix(vec3(1.),env,.07);
vec3 hot=s*s;c+=hot*hot*(night>.5?.34:.12);
c+=sunC*texture2D(rays,v).rgb*beam*(1.-c*.6);
vec3 film=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);c=mix(c,film,.22);c=mix(c,pow(max(c,0.),vec3(.7))*1.04,room);c=mix(c,c*c*(3.-2.*c),.3);
L=dot(c,Y);
c+=(skyC-dot(skyC,Y))*(1.-smoothstep(0.,.5,L))*.07+(sunC-dot(sunC,Y))*smoothstep(.45,1.,L)*.08;
c=mix(vec3(dot(c,Y)),c,1.1-hush*.6);
c*=1.-smoothstep(.36,.82,length(off*vec2(1.05,.86)))*(night>.5?.52:.36)*(1.-room*.6);
c+=(fract(sin(dot(gl_FragCoord.xy+t*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;

type Rgb = [number, number, number];
const tone = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
interface Buffer { tex: WebGLTexture; fb: WebGLFramebuffer }
interface Pass { p: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }

const LOW_W = 320;
const LOW_H = 180;

export class Lens {
  /** False once the graphics card is missing or lost. */
  ok = false;
  private readonly el = document.createElement('canvas');
  private gl: WebGLRenderingContext | null = null;
  private src!: WebGLTexture;
  private low: Buffer[] = [];
  private pass: Record<'shrink' | 'blur' | 'rays' | 'final', Pass> | null = null;
  private pan = 0;
  private rush = 0;

  constructor(private readonly calm: boolean) {
    try {
      this.gl = this.el.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (this.gl) this.build(this.gl);
    } catch (error) {
      console.warn('Camera effects are off on this device:', error);
      this.ok = false;
    }
    this.el.addEventListener('webglcontextlost', () => (this.ok = false));
  }

  private build(gl: WebGLRenderingContext): void {
    const make = (frag: string): Pass => {
      const p = gl.createProgram()!;
      for (const [kind, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
        const s = gl.createShader(kind)!;
        gl.shaderSource(s, text);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      const at: Pass['at'] = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(p, i)!;
        at[name] = gl.getUniformLocation(p, name);
      }
      return { p, at };
    };
    this.pass = { shrink: make(SHRINK), blur: make(BLUR), rays: make(RAYS), final: make(FINAL) };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const texture = () => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
      return tex;
    };
    this.src = texture();
    this.low = [0, 1, 2, 3].map(() => {
      const tex = texture();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LOW_W, LOW_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fb };
    });
    this.ok = true;
  }

  /** Reads the finished frame, relights it and lays it back. */
  draw(ctx: CanvasRenderingContext2D, theme: LevelThemeSpec, w: number, h: number, t: number, hush: number, indoors: boolean): boolean {
    const { gl, pass, el } = this;
    if (!gl || !pass || !this.ok) return false;
    const { canvas } = ctx;
    if (el.width !== canvas.width || el.height !== canvas.height) {
      el.width = canvas.width;
      el.height = canvas.height;
    }
    const run = (use: Pass, to: Buffer | null, input: WebGLTexture, x: number, y: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null);
      gl.viewport(0, 0, to ? LOW_W : el.width, to ? LOW_H : el.height);
      gl.useProgram(use.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, input);
      gl.uniform1i(use.at.a, 0);
      gl.uniform2f(use.at.px, x, y);
    };
    const go = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.src);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, canvas);

    const [tiny, spare, soft, rays] = this.low;
    run(pass.shrink, tiny, this.src, 1 / LOW_W / 3, 1 / LOW_H / 3);
    go();
    run(pass.blur, spare, tiny.tex, 1.6 / LOW_W, 0);
    go();
    run(pass.blur, soft, spare.tex, 0, 1.6 / LOW_H);
    go();
    const sun = shot.sun && !indoors ? shot.sun : null;
    const inside = sun ? Math.max(0, 1 - Math.max(0, Math.abs(sun.x - 0.5) - 0.5) * 3) : 0;
    const sx = sun?.x ?? 0.7;
    const sy = 1 - (sun?.y ?? 0.15);
    run(pass.rays, rays, tiny.tex, 0, 0);
    gl.uniform2f(pass.rays.at.sun, sx, sy);
    gl.uniform1f(pass.rays.at.cut, theme.isNight ? 0.42 : 0.66);
    go();

    const f = pass.final;
    run(f, null, this.src, 1.2 / el.width, 1.2 / el.height);
    for (const [i, name, tex] of [[1, 'soft', soft.tex], [2, 'rays', rays.tex]] as const) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(f.at[name], i);
    }
    this.pan += ((this.calm ? 0 : shot.pan) - this.pan) * 0.2;
    this.rush += ((this.calm ? 0 : shot.rush) - this.rush) * 0.2;
    gl.uniform3fv(f.at.sunC, tone(theme.sunHex));
    gl.uniform3fv(f.at.skyC, tone(theme.skyTopHex));
    gl.uniform3fv(f.at.landC, tone(theme.fogHex));
    gl.uniform2f(f.at.sun, sx, sy);
    gl.uniform2f(f.at.eye, shot.eye.x, 1 - shot.eye.y);
    gl.uniform1f(f.at.night, theme.isNight ? 1 : 0);
    gl.uniform1f(f.at.room, indoors ? 1 : 0);
    gl.uniform1f(f.at.beam, inside * (theme.isNight ? 0.4 : 0.3));
    gl.uniform1f(f.at.hush, hush);
    gl.uniform1f(f.at.pan, this.pan);
    gl.uniform1f(f.at.rush, this.rush);
    gl.uniform1f(f.at.t, t % 10);
    go();
    ctx.save();
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(el, 0, 0, w, h);
    ctx.restore();
    return true;
  }
}
