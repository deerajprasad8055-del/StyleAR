// Render the actual garment against transparent pixels for the 2D fitter.
export async function renderGarment(url) {
  const [THREE, { GLTFLoader }] = await Promise.all([
    import('three'), import('three/addons/loaders/GLTFLoader.js'),
  ]);
  const { scene } = await new GLTFLoader().loadAsync(url);
  const bounds = new THREE.Box3().setFromObject(scene, true);
  const size = bounds.getSize(new THREE.Vector3());
  const half = Math.max(size.x, size.y) * 0.53;
  if (!half) throw new Error('Empty garment');
  scene.position.sub(bounds.getCenter(new THREE.Vector3()));
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.001, 4 * half + size.z);
  camera.position.z = size.z / 2 + 2 * half;
  const light = new THREE.DirectionalLight(0xffffff, 1.8);
  light.position.set(1, 2, 4);
  const stage = new THREE.Scene();
  stage.add(scene, light, new THREE.HemisphereLight(0xffffff, 0xcccccc, 2));
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  try {
    renderer.setSize(768, 768);
    renderer.render(stage, camera);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    scene.traverse(obj => {
      obj.geometry?.dispose();
      for (const material of [obj.material].flat()) {
        if (!material) continue;
        Object.values(material).forEach(value => { if (value?.isTexture) value.dispose(); });
        material.dispose();
      }
    });
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
