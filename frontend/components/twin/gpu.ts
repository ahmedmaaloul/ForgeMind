let software: boolean | undefined;

/**
 * True when WebGL is drawn by the CPU (SwiftShader, llvmpipe): a machine or VM without a
 * usable GPU, a CI runner, or a browser with hardware acceleration off. Every frame of the
 * twin then takes CPU time from the rest of the page, so the stage draws a lighter scene
 * and its controls drop their backdrop blur. Probed once per page load.
 */
export function softwareWebGL(): boolean {
  if (software === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    software = /swiftshader|llvmpipe|softpipe/i.test(name);
  }
  return software;
}
