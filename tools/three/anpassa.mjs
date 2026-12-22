// Anpassar three.js till spelets ljussättning innan den byggs (körs av bygg.sh i den tillfälliga mappen).
// Sedan r163 bryr sig Scene.environment inte om materialens envMapIntensity, och senare versioner lyser upp även Lambert- och
// Phong-material. Spelets material är inställda för det gamla sättet: bara MeshStandardMaterial, med egen styrka per material.
import fs from 'fs';
const f = 'node_modules/three/build/three.module.js'; let s = fs.readFileSync(f, 'utf8');
const byt = (a, b, n) => { const k = s.split(a).length - 1; if (k !== n) throw new Error(`three.js har ändrats: hittade ${k} i stället för ${n} av: ${a}`); s = s.split(a).join(b); };
byt('( material.isMeshStandardMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial ) ? scene.environment : null', 'material.isMeshStandardMaterial ? scene.environment : null', 3);
byt('m_uniforms.envMapIntensity.value = scene.environmentIntensity;', 'm_uniforms.envMapIntensity.value = scene.environmentIntensity * material.envMapIntensity;', 1);
byt('( material.isMeshStandardMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial ) && material.envMap === null && scene.environment !== null', 'material.isMeshStandardMaterial && material.envMap === null && scene.environment !== null', 1);
fs.writeFileSync(f, s);
