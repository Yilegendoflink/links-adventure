import * as THREE from "three";

export function makeScreen(canvas) {
  const width = 256, height = 240;
  const rgba = new Uint8Array(width * height * 4);
  rgba.fill(255);
  let draw;
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
    renderer.setSize(width, height, false);
    const texture = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = true;
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    camera.position.z = 1;
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })));
    draw = () => { texture.needsUpdate = true; renderer.render(scene, camera); };
  } catch {
    // A failed WebGL context can leave the original canvas unavailable to 2D.
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    const context = replacement.getContext("2d");
    const frame = new ImageData(new Uint8ClampedArray(rgba.buffer), width, height);
    draw = () => context.putImageData(frame, 0, 0);
  }
  return {
    present(pixels) {
      for (let i = 0, j = 0; i < pixels.length; i++, j += 4) {
        const rgb = pixels[i];
        rgba[j] = rgb & 255;
        rgba[j + 1] = (rgb >>> 8) & 255;
        rgba[j + 2] = (rgb >>> 16) & 255;
      }
      draw();
    },
    thumbnail() {
      const source = document.createElement("canvas");
      source.width = width; source.height = height;
      source.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer), width, height), 0, 0);
      const small = document.createElement("canvas");
      small.width = 128; small.height = 120;
      const ctx = small.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, 0, 0, 128, 120);
      return small.toDataURL("image/png");
    }
  };
}
