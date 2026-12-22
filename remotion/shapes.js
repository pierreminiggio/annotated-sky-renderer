import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { parseVertexFacet, reliefOf, shapeExtent } from '../lib/shape.js';

const cache = new Map();

/** Loads a real shape model (vertex-facet table), centred on its bounding box, in kilometres. `fitKm`: scale it (uniformly) so its longest side is that long (a model in arbitrary units, such as DAMIT's). */
const loadShape = (file, fitKm, relief) => {
  const key = `${file}:${fitKm ?? ''}:${relief ? 'relief' : ''}`;

  if (!cache.has(key)) {
    cache.set(
      key,
      fetch(staticFile(file))
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Cannot load shape ${file} (${response.status})`);
          }

          return response.text();
        })
        .then((text) => {
          const { positions, indices } = parseVertexFacet(text);
          const { centre, longest } = shapeExtent(positions);
          const k = fitKm ? fitKm / longest : 1;

          for (let i = 0; i < positions.length; i += 3) {
            positions[i] = (positions[i] - centre[0]) * k;
            positions[i + 1] = (positions[i + 1] - centre[1]) * k;
            positions[i + 2] = (positions[i + 2] - centre[2]) * k;
          }

          let geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          geometry.setIndex(new THREE.BufferAttribute(indices, 1));
          geometry.computeVertexNormals();

          if (relief) {
            // no map exists: shade the hollows (crater floors darker, slightly redder, rims a little lighter), as Cassini saw Hyperion
            const depth = reliefOf(positions, indices);
            const colors = new Float32Array(depth.length * 3);

            depth.forEach((d, v) => {
              const warm = Math.max(0, -d); // a hollow: darker and a little redder
              const dark = d < 0 ? 1 + 0.75 * d : 1 + 0.25 * d;
              colors.set([dark * (1 + 0.15 * warm), dark, dark * (1 - 0.25 * warm)], v * 3);
            });
            geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            // crisp crater rims: a crease at 28 degrees keeps the edges of a coarse plate model from smearing into a smooth blob
            geometry = toCreasedNormals(geometry, (28 * Math.PI) / 180);
          }

          return geometry;
        }),
    );
  }

  return cache.get(key);
};

/** The geometry of a real shape model, or null while loading, or when there is no file (the caller then draws the stand-in). */
export function useShapeGeometry(file, fitKm = null, relief = false) {
  const [handle] = useState(() => (file ? delayRender(`shape ${file}`) : null));
  const [geometry, setGeometry] = useState(null);

  useEffect(() => {
    if (!file) {
      return undefined;
    }

    let alive = true;
    loadShape(file, fitKm, relief)
      .then((g) => {
        if (alive) {
          setGeometry(g);
          continueRender(handle);
        }
      })
      .catch((error) => cancelRender(error));

    return () => {
      alive = false;
    };
  }, [file, fitKm]);

  return geometry;
}
