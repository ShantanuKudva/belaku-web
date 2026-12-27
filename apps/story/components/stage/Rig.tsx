// Reads the eased timeline, moves the one camera along its tracks (the first cluster's, then the second's) and sets the colour behind the sets.
// It runs before everything else each frame (priority -1), so the sets and the lantern see this
// frame's camera. It only reads the scroll position, through the Playhead; it never writes it.
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { Color, Quaternion, Vector3 } from 'three';
import { sampleCamera, type CameraPose } from '../../lib/camera-track';
import { demoProgress, demoTrack } from '../../lib/demo';
import { makeSecond, secondProgress } from '../../lib/second';
import { groundAt } from '../../lib/ground';
import type { Playhead } from '../../lib/playhead';
import { aspectOf } from '../../lib/aspect';
import { useScrub } from './scrub';

const pose: CameraPose = { position: new Vector3(), quaternion: new Quaternion(), fov: 45 };
const bg = new Color();

export function Rig({ playhead }: { playhead: Playhead }) {
  const scrub = useScrub();
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  // The start frames the table as the still under the canvas does, so it follows the screen's shape.
  const aspect = useThree((s) => aspectOf(s.size, { width: window.innerWidth, height: window.innerHeight }));
  const track = useMemo(() => demoTrack(aspect), [aspect]);
  // Beats 4 and 6 have a camera of their own, which begins on the last pose of the first cluster's track.
  const second = useMemo(() => makeSecond(aspect), [aspect]);

  useFrame((state, delta) => {
    // A long gap (a hidden tab, a stall) is one step, not a lurch.
    const t = playhead.step(Math.min(100, delta * 1000));
    const p = demoProgress(t);
    const s = scrub.current;
    s.t = t;
    s.p = p;
    s.q = secondProgress(t);
    s.second = second;
    s.now = state.clock.elapsedTime * 1000;

    // The second cluster takes over where the first ends: its first pose is the first's last, so there is no jump.
    // It holds its last pose, the metro's, under the clips.
    if (s.q > 0) second.camera(s.q, s.run, pose);
    else sampleCamera(track, p, pose);
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    if ('fov' in camera && camera.fov !== pose.fov) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();

    scene.background = groundAt(t, bg);

    // The page's own CSS and the budget-phone script read the time from here.
    document.documentElement.dataset.t = t.toFixed(3);
  }, -1);

  return null;
}
