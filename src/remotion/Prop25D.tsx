import React, { useEffect, useMemo, useState } from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';
import * as THREE from 'three';

const TEXTURE_CACHE = new Map<string, THREE.Texture>();
const TEXTURE_PROMISES = new Map<string, Promise<THREE.Texture | null>>();
let SOFT_HALO_TEXTURE: THREE.CanvasTexture | null = null;

function getSoftHaloTexture(): THREE.CanvasTexture | null {
  if (SOFT_HALO_TEXTURE) return SOFT_HALO_TEXTURE;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.38, 'rgba(255, 255, 255, 0.36)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  SOFT_HALO_TEXTURE = tex;
  return tex;
}

/**
 * Loads and caches a transparent PNG THREE.Texture keyed by Remotion `publicPath`.
 * Safe to invoke from the main React tree BEFORE <ThreeCanvas /> renders so
 * Remotion `renderStill` and `renderMedia` never capture a frame before textures are ready.
 */
export function loadCachedPropTexture(publicPath: string): Promise<THREE.Texture | null> {
  const existing = TEXTURE_CACHE.get(publicPath);
  if (existing) return Promise.resolve(existing);

  const pending = TEXTURE_PROMISES.get(publicPath);
  if (pending) return pending;

  const url = staticFile(publicPath);
  const promise = new Promise<THREE.Texture | null>((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        TEXTURE_CACHE.set(publicPath, tex);
        resolve(tex);
      },
      undefined,
      (err) => {
        console.error(`Failed loading Prop25D texture ${publicPath} (${url}):`, err);
        resolve(null);
      }
    );
  });
  TEXTURE_PROMISES.set(publicPath, promise);
  return promise;
}

export function getCachedPropTexture(publicPath: string): THREE.Texture | null {
  return TEXTURE_CACHE.get(publicPath) ?? null;
}

/**
 * Hook for parent components (outside R3F's secondary reconciler) to synchronously call
 * Remotion `delayRender()` until all required prop textures for the current frame are loaded.
 */
export function usePreloadPropTextures(publicPaths: string[]): boolean {
  const key = publicPaths.join('|');
  const allReadySync = publicPaths.every((p) => TEXTURE_CACHE.has(p));
  const [, setTick] = useState(0);

  // Synchronously register delayRender handle during render when any texture is uncached
  const handleRef = React.useRef<number | null>(null);
  if (!allReadySync && handleRef.current === null && publicPaths.length > 0) {
    handleRef.current = delayRender(`Preloading Prop25D textures: ${key}`);
  }

  useEffect(() => {
    if (publicPaths.length === 0) return;
    if (publicPaths.every((p) => TEXTURE_CACHE.has(p))) {
      if (handleRef.current !== null) {
        continueRender(handleRef.current);
        handleRef.current = null;
      }
      return;
    }

    let cancelled = false;
    Promise.all(publicPaths.map((p) => loadCachedPropTexture(p))).then(() => {
      if (handleRef.current !== null) {
        continueRender(handleRef.current);
        handleRef.current = null;
      }
      if (!cancelled) {
        setTick((t) => t + 1);
      }
    });

    return () => {
      cancelled = true;
      if (handleRef.current !== null) {
        continueRender(handleRef.current);
        handleRef.current = null;
      }
    };
  }, [key]);

  return publicPaths.every((p) => TEXTURE_CACHE.has(p));
}

export interface Prop25DProps {
  /** Path under Remotion public/ (e.g. "assets/brass_headset.png") */
  publicPath: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  width: number;
  height: number;
  /** 0..1 normalized progress for metallic copper glint sweep */
  glintProgress?: number;
  /** 0..1 emerald energy glow intensity during surge_night */
  emeraldGlow?: number;
  /** Optional subtle local rim glow / readability lift on dark night stages */
  darkStageRim?: boolean;
  /** Rim tint hex used when darkStageRim is true */
  rimColorHex?: string;
}

/**
 * <Prop25D />: Transparent-PNG 2.5D shadow-casting prop inside the 3D R3F stage.
 * Uses `alphaTest={0.5}` + explicit `customDepthMaterial` (`RGBADepthPacking`) so directional
 * lights cast an exact silhouette shadow of the transparent PNG onto the 3D workbench.
 */
export const Prop25D: React.FC<Prop25DProps> = ({
  publicPath,
  position,
  rotation = [0, 0, 0],
  width,
  height,
  glintProgress = 0,
  emeraldGlow = 0,
  darkStageRim = false,
  rimColorHex = '#CFE2FF',
}) => {
  const [texture, setTexture] = useState<THREE.Texture | null>(() => getCachedPropTexture(publicPath));

  useEffect(() => {
    const cached = getCachedPropTexture(publicPath);
    if (cached) {
      setTexture(cached);
      return;
    }
    const handle = delayRender(`Loading Prop25D texture: ${publicPath}`);
    let disposed = false;

    loadCachedPropTexture(publicPath).then((tex) => {
      if (!disposed && tex) {
        setTexture(tex);
      }
      continueRender(handle);
    });

    return () => {
      disposed = true;
    };
  }, [publicPath]);

  const depthMaterial = useMemo(() => {
    if (!texture) return undefined;
    return new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: texture,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
  }, [texture]);

  useEffect(() => {
    return () => {
      depthMaterial?.dispose();
    };
  }, [depthMaterial]);

  const activeTex = texture ?? getCachedPropTexture(publicPath);
  if (!activeTex) return null;

  const glintActive = glintProgress > 0 && glintProgress < 1;
  const glintOffsetX = (glintProgress - 0.5) * width * 0.9;
  const glintOpacity = glintActive ? Math.sin(glintProgress * Math.PI) * 0.85 : 0;

  return (
    <group position={position} rotation={rotation}>
      {/* Main transparent-PNG plane casting an exact silhouette shadow via alphaTest + customDepthMaterial */}
      <mesh castShadow receiveShadow customDepthMaterial={depthMaterial}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          map={activeTex}
          transparent
          alphaTest={0.5}
          side={THREE.DoubleSide}
          roughness={0.52}
          metalness={0.18}
          emissive={
            emeraldGlow > 0.01
              ? new THREE.Color('#FFDC80')
              : darkStageRim
                ? new THREE.Color('#5A6878')
                : new THREE.Color('#222222')
          }
          emissiveMap={activeTex}
          emissiveIntensity={
            emeraldGlow > 0.01 ? 0.48 + emeraldGlow * 0.55 : darkStageRim ? 0.58 : 0.35
          }
        />
      </mesh>

      {/* Soft feathered radial rim backlight halo on dark-terrain/night scenes (zero hard bubble edge) */}
      {darkStageRim && (
        <mesh position={[0, 0.02, -0.025]}>
          <planeGeometry args={[Math.max(width, height) * 1.48, Math.max(width, height) * 1.48]} />
          <meshBasicMaterial
            map={getSoftHaloTexture() ?? undefined}
            color={rimColorHex}
            transparent
            opacity={0.32}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Subtle contact shadow disc right under the prop */}
      <mesh position={[0, -height * 0.44, -0.01]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[width * 0.34, 16]} />
        <meshBasicMaterial color="#1A120C" transparent opacity={0.32} depthWrite={false} />
      </mesh>

      {/* Deterministic specular glint flash sweep */}
      {glintActive && (
        <group position={[glintOffsetX, height * 0.14, 0.03]}>
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <planeGeometry args={[width * 0.12, height * 0.72]} />
            <meshBasicMaterial
              color="#FFF4C2"
              transparent
              opacity={glintOpacity * 0.65}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          {/* 4-point specular star sparkle */}
          <mesh position={[0, height * 0.14, 0.01]}>
            <planeGeometry args={[width * 0.34, width * 0.045]} />
            <meshBasicMaterial
              color="#FFFFFF"
              transparent
              opacity={glintOpacity}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, height * 0.14, 0.01]}>
            <planeGeometry args={[width * 0.045, width * 0.34]} />
            <meshBasicMaterial
              color="#FFFFFF"
              transparent
              opacity={glintOpacity}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Subtle energy/lantern aura pulse */}
      {emeraldGlow > 0.05 && (
        <mesh position={[0, height * 0.12, -0.02]}>
          <circleGeometry args={[width * 0.56, 20]} />
          <meshBasicMaterial
            color="#38D878"
            transparent
            opacity={emeraldGlow * 0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
};
