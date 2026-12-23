// Draws the states: our own layers inside MapLibre, straight on the graphics card (WebGL 2).
//
// Every shape goes to the card once (mesh.ts). What a year looks like is one small table of colours
// (atlas.ts: a row per district, three per edge, one per capital), which the shaders look up by number.
// So a step to any other year sends the card one table of 50 KB, however much changes on the map, and
// a cheap phone keeps up with a finger on the timeline. (With MapLibre's own fill and line layers and
// feature-state, one year took such a phone over a second: docs/DECISIONS.md, 23 Dec 2026.)
import type { CustomRenderMethodInput, Map as GLMap } from "maplibre-gl";
import { rgb, type Atlas } from "./atlas.ts";
import { dotMesh, edgeMesh, landMesh, type Mesh } from "./mesh.ts";

/** A program for the card, and what a corner of its shape is made of: each part's name and how many
 * numbers it takes. */
interface Shader {
  vertex: string;
  fragment: string;
  corner: Record<string, number>;
}
type Uniforms = Record<string, number | readonly number[]>;

/** Rows in one line of the picture (texture) that holds the table. */
const WIDE = 1024;
const paint = (hex: string) => `vec3(${rgb(hex).map((n) => (n / 255).toFixed(4))})`;
const START = "#version 300 es\nprecision highp float;";
const TABLE = `${START}
uniform mat4 u_matrix;
uniform highp sampler2D u_table;
vec4 row(int n) { return texelFetch(u_table, ivec2(n % ${WIDE}, n / ${WIDE}), 0); }
const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0); // off the screen: nothing to draw`;

const LAND: Shader = {
  corner: { a_corner: 3 }, // its place, the district's number
  vertex: `${TABLE}
in vec3 a_corner;
flat out vec4 v_color;
void main() {
  vec4 c = row(int(a_corner.z));
  v_color = vec4(c.rgb * c.a, c.a);
  gl_Position = c.a == 0.0 ? NOWHERE : u_matrix * vec4(a_corner.xy, 0.0, 1.0);
}`,
  fragment: `${START}
flat in vec4 v_color;
out vec4 color;
void main() { color = v_color; }`,
};

// What u_kind draws along the edges. The first and the third are drawn twice, once per side or mark.
const STRIPS = 0;
const BORDERS = 1;
const MARKS = 2;
const EVERY = 3;
const LINE: Shader = {
  corner: { a_at: 2, a_out: 2, a_end: 2, a_side: 1, a_along: 1, a_edge: 1 }, // mesh.ts, edgeMesh
  vertex: `${TABLE}
uniform vec2 u_size;    // the map's box, in px
uniform float u_world;  // the world's width, in px
uniform int u_kind;
uniform ivec4 u_rows;   // where the rows start: outlines, strips on the left, on the right, marks
uniform vec2 u_widths;  // in px
in vec2 a_at, a_out, a_end;
in float a_side, a_along, a_edge;
flat out vec4 v_color;
flat out float v_half;  // half the line's width
flat out float v_whole; // 1 for a whole line, 0 for a dashed one
out float v_across, v_along;
void main() {
  int edge = int(a_edge);
  vec4 look = row(u_rows.x + edge);
  bool first = gl_InstanceID == 0;
  vec3 color;
  float alpha, width = u_widths.x, aside = 0.0;
  v_whole = 1.0;
  if (u_kind == ${STRIPS}) { // an overlord's colour, just inside a state's border: on the left, on the right
    vec4 strip = row((first ? u_rows.y : u_rows.z) + edge);
    color = strip.rgb;
    alpha = strip.a;
    aside = first ? 0.5 : -0.5;
    v_whole = first ? look.b : look.a;
  } else if (u_kind == ${BORDERS}) { // a state's outer edge, or a border between two
    alpha = max(look.r, look.g);
    float inner = alpha == 0.0 ? 0.0 : look.g / (look.r + look.g);
    color = mix(${paint("#6b5644")}, ${paint("#3b2c20")}, inner);
    width = mix(u_widths.x, u_widths.y, inner);
  } else if (u_kind == ${MARKS}) { // dashes round the place clicked, then a state's outline
    vec4 mark = row(u_rows.w + edge);
    color = ${paint("#2b2118")};
    alpha = first ? 0.75 * mark.g : mark.r;
    width = first ? u_widths.x : u_widths.y;
    v_whole = first ? 0.0 : 1.0;
  } else { // every edge, for the border editor
    color = ${paint("#5b4a3a")};
    alpha = 0.55;
  }
  v_color = vec4(color, 1.0) * alpha;
  v_half = 0.5 * width;
  v_across = a_side * (v_half + 1.0); // a px more, for a soft side
  v_along = a_along * u_world;
  gl_Position = u_matrix * vec4(a_at, 0.0, 1.0);
  vec2 off = a_out * (aside * width + v_across) + a_end * v_half;
  gl_Position.xy += off * vec2(2.0, -2.0) / u_size * gl_Position.w;
  if (alpha == 0.0) gl_Position = NOWHERE;
}`,
  fragment: `${START}
uniform float u_ratio;  // the screen's dots in a px
uniform vec2 u_dash;    // a dash and the gap after it, in line widths; round ends reach into the gap
flat in vec4 v_color;
flat in float v_half, v_whole;
in float v_across, v_along;
out vec4 color;
float inside(float far) { return clamp((v_half - far) * u_ratio + 0.5, 0.0, 1.0); }
void main() {
  vec2 dash = u_dash * 2.0 * v_half;
  float at = mod(v_along, dash.x + dash.y);
  float past = at < dash.x ? 0.0 : min(at - dash.x, dash.x + dash.y - at);
  color = v_color * mix(inside(length(vec2(past, v_across))), inside(abs(v_across)), v_whole);
}`,
};

const DOT: Shader = {
  corner: { a_at: 2, a_from: 1, a_number: 1 }, // its place, the zoom it shows from, the capital's number
  vertex: `${TABLE}
uniform float u_ratio, u_zoom;
uniform ivec4 u_rows;
in vec2 a_at;
in float a_from, a_number;
flat out float v_alpha, v_size;
void main() {
  v_alpha = row(u_rows.x + int(a_number)).a;
  gl_Position = v_alpha == 0.0 || u_zoom < a_from ? NOWHERE : u_matrix * vec4(a_at, 0.0, 1.0);
  gl_PointSize = v_size = 9.2 * u_ratio + 2.0;
}`,
  fragment: `${START}
uniform float u_ratio;
flat in float v_alpha, v_size;
out vec4 color;
void main() {
  float far = length(gl_PointCoord - 0.5) * v_size;
  vec2 inside = clamp(vec2(3.2, 4.6) * u_ratio - far + 0.5, 0.0, 1.0); // the dot, and its rim
  color = vec4(mix(${paint("#fffaf0")}, ${paint("#2b2118")}, inside.x), 1.0) * inside.y * v_alpha;
}`,
};

/** What sits in the graphics card's memory. */
class Card {
  private gl: WebGL2RenderingContext;
  private table: WebGLTexture;
  private programs = new Map<Shader, { program: WebGLProgram; uniforms: { name: string; type: number; at: WebGLUniformLocation }[] }>();
  private shapes = new Map<Mesh, WebGLVertexArrayObject>();

  constructor(gl: WebGL2RenderingContext, table: Uint8Array) {
    this.gl = gl;
    this.table = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.table);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, WIDE, table.length / 4 / WIDE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  send(table: Uint8Array): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.table);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, table.length / 4 / WIDE, gl.RGBA, gl.UNSIGNED_BYTE, table);
  }

  /** Draw a shape, `times` over. `values` may hold more than the shader asks for. */
  draw(shader: Shader, mesh: Mesh, values: Uniforms, times = 1): void {
    const { gl } = this;
    const { program, uniforms } = this.program(shader);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, this.table);
    for (const { name, type, at } of uniforms) {
      const v = values[name] ?? 0;
      if (typeof v === "number") type === gl.FLOAT ? gl.uniform1f(at, v) : gl.uniform1i(at, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v);
      else if (type === gl.INT_VEC4) gl.uniform4iv(at, v);
      else gl.uniformMatrix4fv(at, false, v);
    }
    gl.bindVertexArray(this.shape(mesh, shader, program));
    if (mesh.triangles.length) gl.drawElementsInstanced(gl.TRIANGLES, mesh.triangles.length, gl.UNSIGNED_INT, 0, times);
    else gl.drawArrays(gl.POINTS, 0, mesh.corners.length / 4);
    gl.bindVertexArray(null);
  }

  private program(shader: Shader) {
    const { gl } = this;
    const known = this.programs.get(shader);
    if (known) return known;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, shader.vertex], [gl.FRAGMENT_SHADER, shader.fragment]] as const) {
      const part = gl.createShader(type)!;
      gl.shaderSource(part, source);
      gl.compileShader(part);
      gl.attachShader(program, part);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(`The map cannot be drawn here: ${gl.getProgramInfoLog(program)}`);
    const count = (gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number | null) ?? 0;
    const uniforms = Array.from({ length: count }, (_, i) => gl.getActiveUniform(program, i)!).map(({ name, type }) => ({ name, type, at: gl.getUniformLocation(program, name)! }));
    const made = { program, uniforms };
    this.programs.set(shader, made);
    return made;
  }

  private shape(mesh: Mesh, { corner }: Shader, program: WebGLProgram): WebGLVertexArrayObject {
    const { gl } = this;
    const known = this.shapes.get(mesh);
    if (known) return known;
    const shape = gl.createVertexArray()!;
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh.corners, gl.STATIC_DRAW);
    const stride = Object.values(corner).reduce((a, b) => a + b, 0) * 4;
    let from = 0;
    for (const [name, size] of Object.entries(corner)) {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, from);
      from += size * 4;
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.triangles, gl.STATIC_DRAW);
    this.shapes.set(mesh, shape);
    return shape;
  }
}

/** A size in px at a zoom: [zoom, px] stops with straight lines between them. */
function sized(zoom: number, ...stops: [zoom: number, px: number][]): number {
  const i = stops.findIndex(([z]) => zoom < z);
  if (i <= 0) return stops.at(i)![1]; // before the first stop, or (-1) after the last
  const [z0, a] = stops[i - 1]!,
    [z1, b] = stops[i]!;
  return a + ((b - a) * (zoom - z0)) / (z1 - z0);
}

/** Land being drafted in the border editor. */
export interface Drafted {
  set: Set<number>;
  /** the districts the draft started from: those it gave up show as empty */
  before: number[];
  color: string;
}

export class Painter {
  private map: GLMap;
  private atlas: Atlas;
  private land: Mesh;
  private edges: Mesh;
  private dots: Mesh;
  private look: Float32Array = new Float32Array();
  private marked = false;
  private drafted: Drafted | null = null;
  /** what the card reads: the look, then the marks */
  private table: Uint8Array;
  private sent = false;
  private card: Card | null = null;

  constructor(map: GLMap, atlas: Atlas) {
    this.map = map;
    this.atlas = atlas;
    this.land = landMesh(atlas.shapes);
    this.edges = edgeMesh(atlas.lines);
    this.dots = dotMesh(atlas.dots);
    this.table = new Uint8Array(Math.ceil(atlas.rows.end / WIDE) * WIDE * 4);
    this.addLayers();
    // A phone may take back the card's memory from a page in the background. MapLibre then loads its
    // style again, with every layer but ours.
    map.on("style.load", () => {
      this.card = null;
      this.sent = false;
      this.addLayers();
    });
  }

  /** Put a look (atlas.ts) on the map. */
  show(look: Float32Array): void {
    this.look = look;
    for (let i = 0; i < look.length; i++) this.table[i] = look[i]! + 0.5;
    if (this.drafted) {
      const { set, before, color } = this.drafted;
      for (const d of before) this.table[d * 4 + 3] = 0;
      for (const d of set) this.table.set([...rgb(color), 215], d * 4);
    }
    this.redraw();
  }

  /** Light up edges, from 0 to 1, and put dashes on the edges round a place. */
  mark(lit: Map<number, number>, round: number[]): void {
    const first = this.atlas.rows.mark * 4;
    this.table.fill(0, first);
    for (const [k, strength] of lit) this.table[first + k * 4] = strength * 255;
    for (const k of round) this.table[first + k * 4 + 1] = 255;
    this.marked = lit.size + round.length > 0;
    this.redraw();
  }

  /** Edit mode: this draft over the look, and every district's edge; null leaves it. */
  draft(draft: Drafted | null): void {
    this.drafted = draft;
    this.show(this.look);
  }

  private redraw(): void {
    this.sent = false;
    this.map.triggerRepaint();
  }

  private addLayers(): void {
    const { rows } = this.atlas;
    const lines = [rows.outline, rows.left, rows.right, rows.mark];
    // under the relief, so mountains show through every state's colour
    this.layer("states", "relief", (draw) => draw(LAND, this.land));
    // over the relief, so the shading never dims a border. Strips are thin when zoomed out, or they
    // would cover a small state's own colour.
    this.layer("borders", "coast", (draw, zoom) => {
      draw(LINE, this.edges, { u_rows: lines, u_kind: STRIPS, u_widths: [sized(zoom, [3, 1.3], [4.5, 2.2], [7, 5.2]), 0], u_dash: [2.2, 1.6] }, 2);
      draw(LINE, this.edges, { u_rows: lines, u_kind: BORDERS, u_widths: [sized(zoom, [3, 0.6], [7, 1.4]), sized(zoom, [3, 0.9], [7, 2.2])], u_dash: [1, 0] });
    });
    this.layer("marks", undefined, (draw, zoom) => {
      if (this.drafted) draw(LINE, this.edges, { u_rows: lines, u_kind: EVERY, u_widths: [sized(zoom, [3, 0.5], [7, 1]), 0], u_dash: [1, 0] });
      if (this.marked) draw(LINE, this.edges, { u_rows: lines, u_kind: MARKS, u_widths: [sized(zoom, [3, 1], [7, 1.6]), sized(zoom, [3, 2.2], [7, 3.4])], u_dash: [2, 2] }, 2);
      draw(DOT, this.dots, { u_rows: [rows.capital, 0, 0, 0] });
    });
  }

  /** Add a layer of ours below another one, or on top. */
  private layer(id: string, below: string | undefined, render: (draw: (shader: Shader, mesh: Mesh, values?: Uniforms, times?: number) => void, zoom: number) => void): void {
    const { map } = this;
    map.addLayer(
      {
        id,
        type: "custom",
        render: (gl: WebGL2RenderingContext, { defaultProjectionData }: CustomRenderMethodInput) => {
          const card = (this.card ??= new Card(gl, this.table));
          if (!this.sent) card.send(this.table);
          this.sent = true;
          const zoom = map.getZoom(),
            ratio = map.getPixelRatio();
          const view: Uniforms = {
            u_matrix: defaultProjectionData.mainMatrix as unknown as number[],
            u_size: [gl.drawingBufferWidth / ratio, gl.drawingBufferHeight / ratio],
            u_world: 512 * 2 ** zoom,
            u_ratio: ratio,
            u_zoom: zoom,
          };
          render((shader, mesh, values, times) => card.draw(shader, mesh, { ...view, ...values }, times), zoom);
        },
      },
      below,
    );
  }
}
