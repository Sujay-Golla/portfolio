// How a surface in the room answers to light. three.js can do this for any number and kind of lights; the room always has
// the same four, and knowing that takes well under half the work. The result looks the same. Weak cards also read
// each shadow four times instead of fourteen, which is what they spend most of their time on.
import * as THREE from 'three';

const chunk = THREE.ShaderChunk;
// Of three.js's own code for this only the names stay that the end of its program asks for. The rest is long, and the
// longer a program is, the longer a visit waits before anything can be drawn.
for (const k of ['alphahash_fragment', 'alphahash_pars_fragment', 'aomap_fragment', 'aomap_pars_fragment', 'bumpmap_pars_fragment', 'envmap_physical_pars_fragment', 'iridescence_fragment', 'iridescence_pars_fragment', 'transmission_fragment', 'transmission_pars_fragment']) chunk[k] = '';
chunk.lights_physical_pars_fragment = `
	uniform sampler2D dfgLUT;
	// How strongly a surface mirrors, given how rough it is and how directly it is looked at. Reading a picture is the slow
	// part on a weak card, so there the table becomes a formula (Karis 2014).
	vec2 split( const in float rough, const in float facing ) {
		#ifdef LEAN
			vec4 fit = rough * vec4( - 1.0, - 0.0275, - 0.572, 0.022 ) + vec4( 1.0, 0.0425, 1.04, - 0.04 );
			return vec2( - 1.04, 1.04 ) * ( min( fit.x * fit.x, exp2( - 9.28 * facing ) ) * fit.x + fit.y ) + fit.zw;
		#else
			return textureLod( dfgLUT, vec2( rough, facing ), 0.0 ).rg;
		#endif
	}
	#ifdef USE_CLEARCOAT
		struct PhysicalMaterial { float clearcoat, clearcoatF90; vec3 clearcoatF0; };
		vec3 clearcoatSpecularDirect = vec3( 0.0 ), clearcoatSpecularIndirect = vec3( 0.0 );
	#endif`;

// Wide, smooth shadows. Most of the picture is fully lit or fully shaded: the four outermost readings tell, and only the soft
// edge of a shadow gets all fourteen. The loop costs time even where it is skipped, so weak cards get one without.
const pars = chunk.shadowmap_pars_fragment;
const from = pars.indexOf('shadow = (\n');
const to = pars.indexOf(') * 0.2;', from);
const read = (k) => `textureLod( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${k}, 14, phi ) * radius, shadowCoord.z ), 0.0 )`;
if (from > 0 && to > 0) chunk.shadowmap_pars_fragment = `${pars.slice(0, from)}shadow = ${[10, 11, 12, 13].map(read).join(' + ')};
				if ( shadow > 0.01 && shadow < 3.99 ) {
					for ( int k = 0; k < 10; k ++ ) shadow += ${read('k')};
					shadow /= 14.0;
				} else shadow *= 0.25;
				${pars.slice(to + 8)}
#if defined( LEAN ) && NUM_SPOT_LIGHT_SHADOWS > 0
	float lean( const in sampler2DShadow map, const in SpotLightShadow s, const in vec4 coord, const in vec2 turn ) {
		vec3 p = coord.xyz / coord.w;
		p.z += s.shadowBias;
		vec2 a = turn * s.shadowRadius / s.shadowMapSize, b = vec2( a.y, - a.x ) * 0.62;
		return 0.25 * ( textureLod( map, p + vec3( a, 0.0 ), 0.0 ) + textureLod( map, p - vec3( a, 0.0 ), 0.0 ) + textureLod( map, p + vec3( b, 0.0 ), 0.0 ) + textureLod( map, p - vec3( b, 0.0 ), 0.0 ) );
	}
#endif`;

chunk.lights_physical_fragment = `
	vec3 matte = diffuseColor.rgb * ( 1.0 - metalnessFactor );
	vec3 mirror = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	vec3 toEye = normalize( vViewPosition );
	float facing = saturate( dot( normal, toEye ) );
	// Small rounded edges turn too fast for one pixel to show, so they count as rougher. Otherwise they sparkle.
	vec3 bend = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
	float rough = min( max( roughnessFactor, 0.045 ) + max( max( bend.x, bend.y ), bend.z ), 1.0 );
	vec2 dfg = split( rough, facing );
	float whole = dfg.x + dfg.y;
	float a2 = pow4( rough );
	vec3 back = reflect( - toEye, normal );
	#ifdef USE_CLEARCOAT
		PhysicalMaterial material = PhysicalMaterial( clearcoat, 1.0, vec3( 0.04 ) );
		vec3 geometryViewDir = toEye, geometryClearcoatNormal = normal;
		float coat = min( max( clearcoatRoughness, 0.045 ) + max( max( bend.x, bend.y ), bend.z ), 1.0 );
		float coat2 = pow4( coat );
	#endif`;

// `way` says how much of each lamp gets here, for the baked surfaces. DESK is 0 for what stands on the floor, in the shade of the table.
const spot = (i) => `
		{
			vec3 to = spotLights[ ${i} ].position + vViewPosition;
			float d2 = dot( to, to );
			to *= inversesqrt( d2 );
			float cone = ${i ? 'DESK * ' : ''}smoothstep( spotLights[ ${i} ].coneCos, spotLights[ ${i} ].penumbraCos, dot( to, spotLights[ ${i} ].direction ) );
			#ifdef USE_SHADOWMAP
				#if defined( LEAN ) && defined( BAKED )
					way[ ${i} ] = covered( tCover${i}, vSpotLightCoord[ ${i} ] );
				#else
				if ( receiveShadow && cone > 0.0 ) way[ ${i} ] =
				#ifdef LEAN
					lean( spotShadowMap[ ${i} ], spotLightShadows[ ${i} ], vSpotLightCoord[ ${i} ], turn );
				#else
					getShadow( spotShadowMap[ ${i} ], spotLightShadows[ ${i} ].shadowMapSize, spotLightShadows[ ${i} ].shadowIntensity, spotLightShadows[ ${i} ].shadowBias, spotLightShadows[ ${i} ].shadowRadius, vSpotLightCoord[ ${i} ] );
				#endif
				#endif
			#endif
			LIT( to, spotLights[ ${i} ].color * ( cone * way[ ${i} ] / d2 ) )
		}`;
chunk.lights_fragment_begin = `
	float way[ 2 ];
	way[ 0 ] = way[ 1 ] = 1.0;
	#ifndef DESK
		#define DESK 1.0
	#endif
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
		#ifdef USE_CLEARCOAT
			vec3 gloss = vec3( 0.0 );
			#define COAT( power, v, nl, nh ) { \\
				float e = min( nh * nh / max( v, 0.0001 ), 1.0 ) * ( coat2 - 1.0 ) + 1.0; \\
				gloss += power * ( 0.04 + 0.96 * f ) / max( mix( 2.0 * nl * facing, nl + facing, coat * coat ) * e * e, 0.000001 ); }
		#else
			#define COAT( power, v, nl, nh )
		#endif
		// GGX, worked out from the angles alone: v is how far the lamp and the eye are apart.
		#define LIT( to, light ) { \\
			float nl = saturate( dot( normal, to ) ), v = 2.0 + 2.0 * dot( to, toEye ), nh = nl + facing; \\
			float d = min( nh * nh / max( v, 0.0001 ), 1.0 ) * ( a2 - 1.0 ) + 1.0, f = 1.0 - 0.5 * sqrt( max( v, 0.0 ) ); \\
			f = f * f * f * f * f; \\
			vec3 power = ( light ) * nl; \\
			glint += power * ( mirror + ( 1.0 - mirror ) * f ) / max( mix( 2.0 * nl * facing, nl + facing, a ) * d * d, 0.000001 ); \\
			COAT( power, v, nl, nh ) \\
			SCATTER( power ) }
		#if NUM_SPOT_LIGHTS > 1
			#if defined( LEAN ) && ! defined( BAKED )
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				vec2 turn = vec2( cos( phi ), sin( phi ) ) * 0.95;
			#endif
			${spot(0)}
			${spot(1)}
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
		#ifdef USE_CLEARCOAT
			clearcoatSpecularDirect = gloss * RECIPROCAL_PI * 0.5 * coat2;
		#endif
	}`;

// What the room itself throws back: a soft light from all around, and a reflection.
chunk.lights_fragment_maps = `
	#ifdef USE_ENVMAP
		back = normalize( mix( back, normal, a2 ) );
		float mip = roughnessToMip( rough );
		#ifdef LEAN
			mip = floor( mip + 0.5 ); // one size of the picture instead of two mixed
		#endif
		vec3 seenThere = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( back, viewMatrix ), mip ).rgb * envMapIntensity;
		vec3 average = mirror + ( 1.0 - mirror ) * 0.047619;
		reflectedLight.indirectSpecular = seenThere * ( mirror * dfg.x + dfg.y ) * ( 1.0 + average * ( 1.0 - whole ) / ( 1.0 - ( 1.0 - whole ) * average ) );
		#ifdef USE_CLEARCOAT
			vec2 thin = split( coat, facing );
			clearcoatSpecularIndirect = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( reflect( - toEye, normal ), viewMatrix ), roughnessToMip( coat ) ).rgb * envMapIntensity * ( 0.04 * thin.x + thin.y );
		#endif
		#ifndef BAKED
			vec3 around = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( normal, viewMatrix ), ENVMAP_MAX_LOD ).rgb * envMapIntensity;
			reflectedLight.indirectDiffuse = around * matte * ( 1.0 - ( 0.04 * dfg.x + dfg.y ) * ( 1.0 + 0.0857 * ( 1.0 - whole ) ) );
		#endif
	#endif`;
chunk.lights_fragment_end = '';

/** Says how much work the surfaces under `root` may be. True if that is a change, and their shaders have to be made anew. */
export function effort(root, lean) {
  let changed = false;
  root.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m?.isMeshStandardMaterial || 'LEAN' in m.defines === lean) continue;
      if (lean) m.defines.LEAN = ''; else delete m.defines.LEAN;
      m.needsUpdate = changed = true;
    }
  });
  return changed;
}
