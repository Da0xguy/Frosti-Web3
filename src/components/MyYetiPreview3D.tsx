import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CharacterId, CustomCharacterColors, YetiColorId, YetiEmoteKind } from '../types';
import { getCharacterSpec } from '../data/gameCatalog';
import { animateYetiWalk, buildYetiRig } from '../three/yetiBuilder';
import { getRosterCharacter, toRosterCharacterId } from '../data/characterRoster';

interface MyYetiPreview3DProps {
  characterId?: CharacterId;
  colorwayId: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId: string;
  scarfId: string;
  outfitId?: string;
  heightClass?: string;
  roleLabel?: string;
}

export const MyYetiPreview3D: React.FC<MyYetiPreview3DProps> = ({
  characterId = 'lofi_yeti',
  colorwayId,
  customColors,
  hatId,
  scarfId,
  outfitId = 'outfit_hoodie',
  heightClass = 'h-64',
  roleLabel,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({ characterId, colorwayId, customColors, hatId, scarfId, outfitId });
  const dirtyRef = useRef(true);
  const [previewEmote, setPreviewEmote] = useState<YetiEmoteKind>('none');
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const emoteRef = useRef<YetiEmoteKind>('none');

  useEffect(() => {
    emoteRef.current = previewEmote;
  }, [previewEmote]);

  useEffect(() => {
    propsRef.current = { characterId, colorwayId, customColors, hatId, scarfId, outfitId };
    dirtyRef.current = true;
  }, [characterId, colorwayId, customColors, hatId, scarfId, outfitId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setSize(container.clientWidth || 360, container.clientHeight || 300);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#09192e');
    scene.fog = new THREE.FogExp2('#09192e', 0.045);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 360) / (container.clientHeight || 300),
      0.1,
      50
    );
    camera.position.set(0, 1.75, 5.25);
    camera.lookAt(0, 1.32, 0);

    scene.add(new THREE.HemisphereLight('#bae6fd', '#0f2942', 0.85));

    const key = new THREE.DirectionalLight('#fff7ed', 1.6);
    key.position.set(4, 7, 5);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(512, 512);
    key.shadow.bias = -0.0005;
    scene.add(key);

    const rim = new THREE.DirectionalLight('#38bdf8', 1.0);
    rim.position.set(-5, 4, -4);
    scene.add(rim);

    // Pedestal ice plinth
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.55, 0.28, 32),
      new THREE.MeshPhysicalMaterial({
        color: '#0e3454',
        roughness: 0.22,
        clearcoat: 0.85,
      })
    );
    plinth.position.y = -0.14;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const plinthRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.035, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.01;
    scene.add(plinthRing);

    const actorHolder = new THREE.Group();
    scene.add(actorHolder);

    let rig = buildYetiRig({
      characterId: propsRef.current.characterId,
      colorwayId: propsRef.current.colorwayId,
      customColors: propsRef.current.customColors,
      hatId: propsRef.current.hatId,
      scarfId: propsRef.current.scarfId,
      outfitId: propsRef.current.outfitId,
      isPlayer: true,
    });
    actorHolder.add(rig.root);

    let dragYaw = 0.28;
    let isDragging = false;
    let lastX = 0;

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      dragYaw += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onUp = () => {
      isDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!container) return;
      const cw = container.clientWidth || 360;
      const ch = container.clientHeight || 300;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    const timer = new THREE.Timer();
    timer.connect(document);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as Partial<WebGL2RenderingContext> | null;
      if (
        !gl ||
        typeof gl.fenceSync !== 'function' ||
        typeof gl.getSyncParameter !== 'function' ||
        typeof gl.deleteSync !== 'function' ||
        gl.SYNC_GPU_COMMANDS_COMPLETE === undefined
      ) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush?.();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter!(sync, gl.SYNC_STATUS!);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync!(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(0.05, timer.getDelta());
      const t = timer.getElapsed();

      if (dirtyRef.current) {
        actorHolder.remove(rig.root);
        rig = buildYetiRig({
          characterId: propsRef.current.characterId,
          colorwayId: propsRef.current.colorwayId,
          customColors: propsRef.current.customColors,
          hatId: propsRef.current.hatId,
          scarfId: propsRef.current.scarfId,
          outfitId: propsRef.current.outfitId,
          isPlayer: true,
        });
        actorHolder.add(rig.root);
        dirtyRef.current = false;
      }

      if (!isDragging) {
        dragYaw += dt * 0.45;
      }
      rig.root.rotation.y = dragYaw;
      const activeEmote = emoteRef.current;
      animateYetiWalk(rig, {
        speed: activeEmote === 'none' ? 48 : 0,
        dt,
        elapsedTime: t,
        emote: activeEmote,
      });

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      envTex.dispose();
      timer.dispose();
      renderer.dispose();
    };
  }, []);

  const charSpec = getCharacterSpec(characterId);
  const rosterSpec = getRosterCharacter(toRosterCharacterId(characterId));

  return (
    <div className={`relative ${heightClass} w-full overflow-hidden rounded-xl border border-slate-800 bg-[#09192e]`}>
      {webglUnavailable ? (
        <img
          src="/src/assets/images/frost_arena_banner_1794874871724.jpg"
          alt={`${charSpec.name} preview`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-80"
        />
      ) : (
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      )}
      <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-slate-600/80 bg-slate-900/92 px-2.5 py-1 text-[11px] font-semibold">
        <span className="text-slate-50">{rosterSpec.name}</span>
        <span className="text-slate-400 mx-1">·</span>
        <span className="text-sky-200">{roleLabel || charSpec.species}</span>
      </div>
      <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1 rounded-lg border border-slate-600/80 bg-slate-900/92 p-1">
        {(
          [
            { id: 'none', label: 'Walk' },
            { id: 'wave', label: 'Wave' },
            { id: 'dance', label: 'Dance' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPreviewEmote(item.id)}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
              previewEmote === item.id
                ? 'bg-sky-400 text-slate-950'
                : 'text-slate-200 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <span className="pointer-events-none absolute bottom-2.5 right-3 rounded bg-slate-900/80 px-2 py-0.5 text-[11px] text-slate-200">
        Drag to rotate 3D Hero
      </span>
    </div>
  );
};
