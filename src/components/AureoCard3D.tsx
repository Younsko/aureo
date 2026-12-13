import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface AureoCard3DProps {
  holderName?: string;
  subtitle?: string;
}

export const AureoCard3D: React.FC<AureoCard3DProps> = ({
  holderName = 'AUREO PRIVATE',
  subtitle = 'OBSIDIAN · EMERALD',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;
    let isVisible = true;

    try {
      const width = container.clientWidth || 300;
      const height = container.clientHeight || 184;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
      camera.position.set(0, 0, 5.2);

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Rounded rectangle card shape
      const w = 3.1;
      const h = 1.95;
      const r = 0.16;
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2 + r, -h / 2);
      shape.lineTo(w / 2 - r, -h / 2);
      shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
      shape.lineTo(w / 2, h / 2 - r);
      shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
      shape.lineTo(-w / 2 + r, h / 2);
      shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
      shape.lineTo(-w / 2, -h / 2 + r);
      shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

      const cardGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.02,
        bevelThickness: 0.02,
      });
      cardGeo.center();

      const cardMat = new THREE.MeshStandardMaterial({
        color: 0x101412,
        metalness: 0.82,
        roughness: 0.28,
      });

      const cardGroup = new THREE.Group();
      const cardMesh = new THREE.Mesh(cardGeo, cardMat);
      cardGroup.add(cardMesh);

      // Gold EMV chip
      const chipGeo = new THREE.BoxGeometry(0.42, 0.3, 0.02);
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xe2be7f,
        metalness: 0.92,
        roughness: 0.22,
      });
      const chip = new THREE.Mesh(chipGeo, goldMat);
      chip.position.set(-0.92, 0.16, 0.045);
      cardGroup.add(chip);

      // Geometric Gold "A" prism bar accents
      const barGeo = new THREE.BoxGeometry(0.11, 0.72, 0.02);
      const leftBar = new THREE.Mesh(barGeo, goldMat);
      leftBar.position.set(0.75, 0.02, 0.045);
      leftBar.rotation.z = -0.35;
      cardGroup.add(leftBar);

      const rightBar = new THREE.Mesh(barGeo, goldMat);
      rightBar.position.set(1.01, 0.02, 0.045);
      rightBar.rotation.z = 0.35;
      cardGroup.add(rightBar);

      // Subtle emerald accent strip
      const emeraldGeo = new THREE.BoxGeometry(2.6, 0.035, 0.015);
      const emeraldMat = new THREE.MeshStandardMaterial({
        color: 0x3e9e68,
        metalness: 0.7,
        roughness: 0.3,
      });
      const strip = new THREE.Mesh(emeraldGeo, emeraldMat);
      strip.position.set(0, -0.68, 0.045);
      cardGroup.add(strip);

      scene.add(cardGroup);

      // Lights: warm champagne gold + botanical emerald rim
      scene.add(new THREE.AmbientLight(0xffffff, 0.55));
      const goldLight = new THREE.DirectionalLight(0xf3d59c, 2.2);
      goldLight.position.set(3, 3, 4);
      scene.add(goldLight);

      const emeraldLight = new THREE.PointLight(0x3e9e68, 2.4, 12);
      emeraldLight.position.set(-3, -2, 3);
      scene.add(emeraldLight);

      let targetRx = 0.12;
      let targetRy = -0.22;

      const onPointerMove = (e: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        targetRy = nx * 0.35;
        targetRx = -ny * 0.22;
      };

      const onPointerLeave = () => {
        targetRx = 0.12;
        targetRy = -0.22;
      };

      container.addEventListener('pointermove', onPointerMove);
      container.addEventListener('pointerleave', onPointerLeave);

      const observer = new IntersectionObserver(
        (entries) => {
          isVisible = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.1 }
      );
      observer.observe(container);

      const clock = new THREE.Clock();
      const renderLoop = () => {
        frameId = requestAnimationFrame(renderLoop);
        if (!isVisible || document.hidden) return;

        const t = clock.getElapsedTime();
        const breathe = reducedMotion ? 0 : Math.sin(t * 1.1) * 0.04;
        cardGroup.rotation.x += (targetRx + breathe - cardGroup.rotation.x) * 0.08;
        cardGroup.rotation.y += (targetRy + breathe * 0.6 - cardGroup.rotation.y) * 0.08;
        renderer?.render(scene, camera);
      };

      renderer.render(scene, camera);
      renderLoop();

      return () => {
        cancelAnimationFrame(frameId);
        observer.disconnect();
        container.removeEventListener('pointermove', onPointerMove);
        container.removeEventListener('pointerleave', onPointerLeave);
        cardGeo.dispose();
        chipGeo.dispose();
        barGeo.dispose();
        emeraldGeo.dispose();
        cardMat.dispose();
        goldMat.dispose();
        emeraldMat.dispose();
        renderer?.dispose();
      };
    } catch {
      setWebglFailed(true);
      renderer?.dispose();
      return undefined;
    }
  }, []);

  if (webglFailed) {
    return (
      <div
        style={{
          height: 184,
          borderRadius: 18,
          background: 'linear-gradient(135deg, #101512, #1B241E)',
          border: '1px solid rgba(226,190,127,0.35)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          color: '#F3F5F3',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 700, letterSpacing: '0.08em', color: '#E2BE7F' }}>{holderName}</span>
          <span style={{ fontSize: '0.72rem', opacity: 0.7 }}>{subtitle}</span>
        </div>
        <div style={{ width: 34, height: 24, borderRadius: 5, background: '#E2BE7F' }} />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-label="Carte Aureo 3D interactive"
      style={{
        width: '100%',
        height: 184,
        cursor: 'grab',
        touchAction: 'pan-y',
      }}
    />
  );
};

export default AureoCard3D;
