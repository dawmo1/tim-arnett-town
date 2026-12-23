// Atmosphere and colour grade (graphics pass, 2026-12-19). Two cheap changes that touch the whole picture:
// - Fog: three.js's linear fog, plus thinner haze along view rays that climb (towers, hills and the bluffs stand out
//   against the sky instead of washing into it) and a glow of the sun's / moon's own colour in the haze towards it
//   (sunsets warm the far end of the street). Patched into the shared fog chunks before anything compiles, so every
//   fogged material gets it for a few instructions a pixel; no new uniforms (the sun is the scene's first directional
//   light, read where the material has lights).
// - Grade: the last pass (tone mapping + sRGB, which runs anyway) also does a gentle contrast curve, saturation, a
//   time-of-day tint and a soft vignette. `grade` holds the knobs; daynight.js moves them with the sky.
import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const SC = THREE.ShaderChunk;
if (!SC.fog_vertex.includes('vFogPos')) {
  SC.fog_pars_vertex = SC.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogPos;');
  SC.fog_vertex = SC.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvFogPos = mvPosition.xyz;');
  SC.fog_pars_fragment = SC.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogPos;');
  SC.fog_fragment = `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		fogFactor = max( fogFactor, 0.35 * vFogDepth / ( vFogDepth + 700.0 ) ); // aerial haze from close in: depth
	#endif
	vec3 fogC = fogColor;
	{
		vec3 fogDir = vFogPos / max( length( vFogPos ), 0.001 );
		float climb = dot( fogDir, viewMatrix[ 1 ].xyz ); // the ray's slope in the world (+ up)
		fogFactor *= 1.0 - 0.5 * smoothstep( 0.02, 0.45, climb );
		#if ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) ) && NUM_DIR_LIGHTS > 0
			float fs = max( dot( fogDir, directionalLights[ 0 ].direction ), 0.0 );
			fogC += directionalLights[ 0 ].color * ( fs * fs * fs * fs * fs * fs * fs * fs * 0.055 );
		#endif
	}
	// (a pixel that came out as no number, at a triangle's edge: the air's colour, or it flashed white: ao.js CLEAN)
	if ( any( equal( floatBitsToUint( gl_FragColor.rgb ) & uvec3( 0x7f800000u ), uvec3( 0x7f800000u ) ) ) ) gl_FragColor.rgb = fogC * 0.4;
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
#endif
`;
}

export const grade = {
  sat: { value: 1.08 }, con: { value: 1.06 }, vig: { value: 0.22 }, exp: { value: 1 },
  lift: { value: new THREE.Color(0, 0, 0) }, tint: { value: new THREE.Color(1, 1, 1) },
  // split tone: shadows lean one way (cool teal by day), highlights the other (warm)
  shadow: { value: new THREE.Color(0.96, 1.0, 1.04) }, high: { value: new THREE.Color(1.03, 1.0, 0.95) },
};

// OutputPass with the grade folded into its shader (no extra full-screen pass)
export function gradedOutputPass() {
  const p = new OutputPass();
  Object.assign(p.uniforms, { gSat: grade.sat, gCon: grade.con, gVig: grade.vig, gLift: grade.lift, gTint: grade.tint, gSh: grade.shadow, gHi: grade.high, gExp: grade.exp });
  p.material.uniforms = p.uniforms;
  p.material.fragmentShader = p.material.fragmentShader
    .replace('varying vec2 vUv;', 'varying vec2 vUv;\n\t\tuniform float gSat, gCon, gVig, gExp; uniform vec3 gLift, gTint, gSh, gHi;')
    .replace('// color space', `// grade (display-referred, before the sRGB curve)
			{
				vec3 c = clamp( gl_FragColor.rgb * gExp, 0.0, 1.0 ) * gTint;
				float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
				c = max( mix( vec3( l ), c, gSat ), 0.0 );
				c *= mix( gSh, gHi, smoothstep( 0.05, 0.6, l ) );
				// contrast round mid grey in a perceptual-ish space (sqrt), so shadows don't crush
				vec3 s = sqrt( c ); s = clamp( ( s - 0.5 ) * gCon + 0.5, 0.0, 1.0 ); c = s * s;
				c += gLift * ( 1.0 - c );
				vec2 q = vUv - 0.5; c *= 1.0 - gVig * smoothstep( 0.18, 0.75, dot( q, q ) * 2.2 );
				gl_FragColor.rgb = c;
			}
			// color space`);
  return p;
}
