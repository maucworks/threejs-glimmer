// Allow importing *.vert and *.frag files as raw strings (with ?raw)
declare module "*.vert?raw" {
  const src: string;
  export default src;
}
declare module "*.frag?raw" {
  const src: string;
  export default src;
}
