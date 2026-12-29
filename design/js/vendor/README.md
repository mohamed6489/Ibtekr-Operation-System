`three-0.188.0.min.js` is `three@0.188.0` (MIT, its notice is at the top of the file), cut down to what `js/mug3d.js` names and nothing else.
The preview of a mug asks for it, alone and only then: every other page and product goes on without it, and a browser that cannot have it
shows the mug's photographs instead (`js/turn.js`).

- from `https://registry.npmjs.org/three/-/three-0.188.0.tgz`, integrity
  `sha512-GaivmqgAanchd5Jcw3qV2BY6HwWjkJsYDIuG7MHFNAiVFqrJJjgUtZR+wfCNNIfoWb7pFGcI5nywzfeyvCamYg==`
- put together with `esbuild@0.28.2`: `esbuild entry.mjs --bundle --format=esm --minify --target=es2022 --legal-comments=inline`,
  where `entry.mjs` is this one line:

```js
export { BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, ColorManagement, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Texture, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';
```

- sha256 `69d336ece4ef7c72eab7af52d6b6044ac8fc73f766f296558007c9142b3c55d9`

It is cached for a year (`design/.htaccess`), so a new version is a file with its own number in its name, and `js/mug3d.js` names it.
To refresh: `npm pack three@<ver>` outside the repo, check the tarball against `npm view three@<ver> dist.integrity`, build it as above, and
change the version, the integrity and the sha256 here.
