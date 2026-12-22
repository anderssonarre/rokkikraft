// Ingången till js/vendor/three-r187.min.js: hela three.js plus GLTFLoader som ett vanligt skript med global THREE.
export * from 'three';
export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ColorManagement, ShaderChunk } from 'three';
// Spelet räknar färger utan three.js färghantering (alla färger och ljus är inställda för det).
ColorManagement.enabled = false;
// Bumpkartor (hjulspåren): sedan r158 mäts lutningen per bildpunkt i stället för per meter, så att djupet ändras med avståndet
// till kameran. Här återställs mätningen per meter.
ShaderChunk.bumpmap_pars_fragment = ShaderChunk.bumpmap_pars_fragment.replace(/normalize\( (dFd[xy]\( surf_pos\.xyz \)) \)/g, '$1');
