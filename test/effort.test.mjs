import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Mesh, MeshStandardMaterial } from 'three';
import { effort } from '../src/scripts/room/shine.js';

// The room waits until nothing changes any more. If this said "changed" every time, it would never draw again.
test('asking for the same effort again changes nothing', () => {
  const root = new Group();
  root.add(new Mesh(undefined, new MeshStandardMaterial()), new Mesh(undefined, [new MeshStandardMaterial(), new MeshStandardMaterial()]));
  for (const lean of [true, false, true]) {
    assert.equal(effort(root, lean), true);
    assert.equal(effort(root, lean), false);
  }
});
