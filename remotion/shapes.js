import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import * as THREE from 'three';
import { parseVertexFacet, shapeExtent } from '../lib/shape.js';

const cache = new Map();

/** Loads a real shape model (vertex-facet table), centred on its bounding box, in kilometres. */
const loadShape = (file) => {
  if (!cache.has(file)) {
    cache.set(
      file,
      fetch(staticFile(file))
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Cannot load shape ${file} (${response.status})`);
          }

          return response.text();
        })
        .then((text) => {
          const { positions, indices } = parseVertexFacet(text);
          const { centre } = shapeExtent(positions);

          for (let i = 0; i < positions.length; i += 3) {
            positions[i] -= centre[0];
            positions[i + 1] -= centre[1];
            positions[i + 2] -= centre[2];
          }

          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          geometry.setIndex(new THREE.BufferAttribute(indices, 1));
          geometry.computeVertexNormals();

          return geometry;
        }),
    );
  }

  return cache.get(file);
};

/** The geometry of a real shape model, or null while loading, or when there is no file (the caller then draws the stand-in). */
export function useShapeGeometry(file) {
  const [handle] = useState(() => (file ? delayRender(`shape ${file}`) : null));
  const [geometry, setGeometry] = useState(null);

  useEffect(() => {
    if (!file) {
      return undefined;
    }

    let alive = true;
    loadShape(file)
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
  }, [file]);

  return geometry;
}
