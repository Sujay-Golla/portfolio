// How a surface in the room answers to light. three.js can do this for any number and kind of lights; the room always has
// the same four, and knowing that takes well under half the work. The result looks the same. Weak cards also read
// each shadow four times instead of fourteen, which is what they spend most of their time on.
import * as THREE from 'three';

const chunk = THREE.ShaderChunk;
/** Leaves three.js's own code to the few surfaces with a clear coat over them. */
const only = (name, code) => { chunk[name] = `#ifdef PHYSICAL\n${chunk[name]}\n#else\n${code}\n#endif`; };

// Wide, smooth shadows. Most of the picture is fully lit or fully shaded: the four outermost readings tell, and only the soft
// edge of a shadow gets all fourteen. The loop costs time even where it is skipped, so weak cards get a shader without it.
const pars = chunk.shadowmap_pars_fragment;
const from = pars.indexOf('shadow = (\n');
const to = pars.indexOf(') * 0.2;', from);
const read = (k, n) => `textureLod( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${k}, ${n}, phi ) * radius, shadowCoord.z ), 0.0 )`;
const four = (first, n) => [0, 1, 2, 3].map((k) => read(first + k, n)).join(' + ');
if (from > 0 && to > 0) chunk.shadowmap_pars_fragment = `${pars.slice(0, from)}
				#ifdef LEAN
					shadow = ( ${four(1, 5)} ) * 0.25;
				#else
					shadow = ${four(10, 14)};
					if ( shadow > 0.01 && shadow < 3.99 ) {
						for ( int k = 0; k < 10; k ++ ) shadow += ${read('k', 14)};
						shadow /= 14.0;
					} else shadow *= 0.25;
				#endif
				${pars.slice(to + 8)}`;

only('lights_physical_fragment', `
	vec3 bend = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
	float rough = min( max( roughnessFactor, 0.045 ) + max( max( bend.x, bend.y ), bend.z ), 1.0 );
	vec3 matte = diffuseColor.rgb * ( 1.0 - metalnessFactor );
	vec3 mirror = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	vec3 toEye = normalize( vViewPosition );
	float facing = saturate( dot( normal, toEye ) );
	vec2 dfg = textureLod( dfgLUT, vec2( rough, facing ), 0.0 ).rg;
	float whole = dfg.x + dfg.y;
	float a2 = pow4( rough );`);

// `way` says how much of each lamp gets here, for the baked surfaces. Something ON_FLOOR is in the shade of the table.
const spot = (i, where = '') => `
		{
			vec3 to = spotLights[ ${i} ].position + vViewPosition;
			float d2 = dot( to, to );
			to *= inversesqrt( d2 );
			float cone = smoothstep( spotLights[ ${i} ].coneCos, spotLights[ ${i} ].penumbraCos, dot( to, spotLights[ ${i} ].direction ) );
			#ifdef USE_SHADOWMAP
				if ( receiveShadow && cone > 0.0 ) way[ ${i} ] = getShadow( spotShadowMap[ ${i} ], spotLightShadows[ ${i} ].shadowMapSize, spotLightShadows[ ${i} ].shadowIntensity, spotLightShadows[ ${i} ].shadowBias, spotLightShadows[ ${i} ].shadowRadius, vSpotLightCoord[ ${i} ] );
			#endif
			${where}LIT( to, spotLights[ ${i} ].color * ( cone * way[ ${i} ] / d2 ) )
		}`;
only('lights_fragment_begin', `
	float way[ 2 ];
	way[ 0 ] = way[ 1 ] = 1.0;
	{
		vec3 more = ( 1.0 + mirror * ( 1.0 / whole - 1.0 ) ) * RECIPROCAL_PI * 0.5 * a2;
		vec3 paint = matte * RECIPROCAL_PI;
		vec3 glint = vec3( 0.0 ), glow = vec3( 0.0 );
		float a = rough * rough;
		#ifdef BAKED
			#define SCATTER( power )
		#else
			#define SCATTER( power ) glow += power * ( 0.96 - 0.96 * f );
		#endif
		#define LIT( to, light ) { \\
			float nl = saturate( dot( normal, to ) ); \\
			vec3 h = normalize( to + toEye ); \\
			float nh = saturate( dot( normal, h ) ), f = 1.0 - saturate( dot( toEye, h ) ), d = nh * nh * ( a2 - 1.0 ) + 1.0; \\
			f = f * f * f * f * f; \\
			vec3 power = ( light ) * nl; \\
			glint += power * ( mirror + ( 1.0 - mirror ) * f ) / max( mix( 2.0 * nl * facing, nl + facing, a ) * d * d, 0.000001 ); \\
			SCATTER( power ) }
		#if NUM_SPOT_LIGHTS > 1
			${spot(0)}
			#ifndef ON_FLOOR
				${spot(1)}
			#endif
		#endif
		#if NUM_POINT_LIGHTS > 0
			if ( pointLights[ 0 ].color.r > 0.0 ) {
				vec3 to = pointLights[ 0 ].position + vViewPosition;
				float d2 = dot( to, to );
				float fade = saturate( 1.0 - pow2( d2 / pow2( pointLights[ 0 ].distance ) ) );
				to *= inversesqrt( d2 );
				LIT( to, pointLights[ 0 ].color * ( fade * fade / d2 ) )
			}
		#endif
		#if NUM_DIR_LIGHTS > 0 && ! defined( BAKED )
			if ( directionalLights[ 0 ].color.r > 0.0 ) LIT( directionalLights[ 0 ].direction, directionalLights[ 0 ].color )
		#endif
		reflectedLight.directSpecular = glint * more;
		reflectedLight.directDiffuse = glow * paint;
	}`);

// What the room itself throws back: a soft light from all around, and a reflection.
only('lights_fragment_maps', `
	#ifdef USE_ENVMAP
		vec3 back = normalize( mix( reflect( - toEye, normal ), normal, pow4( rough ) ) );
		vec3 seenThere = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( back, viewMatrix ), roughnessToMip( rough ) ).rgb * envMapIntensity;
		vec3 average = mirror + ( 1.0 - mirror ) * 0.047619;
		reflectedLight.indirectSpecular = seenThere * ( mirror * dfg.x + dfg.y ) * ( 1.0 + average * ( 1.0 - whole ) / ( 1.0 - ( 1.0 - whole ) * average ) );
		#ifndef BAKED
			vec3 around = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( normal, viewMatrix ), ENVMAP_MAX_LOD ).rgb * envMapIntensity;
			reflectedLight.indirectDiffuse = around * matte * ( 1.0 - ( 0.04 * dfg.x + dfg.y ) * ( 1.0 + 0.0857 * ( 1.0 - whole ) ) );
		#endif
	#endif`);
only('lights_fragment_end', '');

/** Says how much work the surfaces under `root` may be. True if that is a change, and their shaders have to be made anew. */
export function effort(root, lean) {
  let changed = false;
  root.traverse((o) => {
    const m = o.material;
    if (!m?.isMeshStandardMaterial || !!m.defines.LEAN === lean) return;
    if (lean) m.defines.LEAN = ''; else delete m.defines.LEAN;
    m.needsUpdate = changed = true;
  });
  return changed;
}
