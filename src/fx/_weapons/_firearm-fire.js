// Shared firing cycle for the firearm assets: a looping rest -> recoil/action -> settle cycle, a port-ejected
// casing, and the muzzle effect. Pass `shots` for a fixed-range demo that adds tracers and wall impacts.

import { chain, clamp, fit } from "../../core/index.js";
import * as tracerFx from "../projectiles/bullet-tracer.js";
import * as impactFx from "../impacts/bullet-impact.js";
import { casing, drawCasing } from "../projectiles/_lib.js";

export function createFirearmCycle(o, cfg) {
  const { fire, muzzle, muzzleX, muzzleY, muzzleOpts = {}, drawWeapon, poseAt, shell, tracerLength = 120, shots: demoTimes = null } = cfg;
  const shots = demoTimes ?? [{ t: fire }];
  const shotTimes = shots.map((s) => s.t);
  const D = Math.max(...shotTimes) + muzzle.meta.duration + 0.1;
  const B = fit(shell.colors, 4);
  const cues = () => {
    const list = [];
    for (const s of shots) {
      list.push({ fx: muzzle, t: s.t, until: D, x: muzzleX, height: -muzzleY, eject: false, ...muzzleOpts });
      if (demoTimes) {
        const fly = s.hit - s.t;
        list.push({ fx: tracerFx, t: s.t, until: s.hit, x: (u) => muzzleX + 4 + (u - s.t) * ((s.tx - muzzleX - 14) / fly), y: muzzleY, length: tracerLength });
        list.push({ fx: s.impact ?? impactFx, t: s.hit, x: s.tx, height: -muzzleY, ...(s.impactOpts ?? {}) });
      }
    }
    return chain(list);
  };
  let t = 0, base = cues()(o);
  return {
    update(dt) {
      t += dt;
      if (t >= D) {
        t -= D;
        base = cues()(o);
        base.update(t);
      } else base.update(dt);
    },
    drawBack(p, time) {
      base.drawBack(p);
      drawWeapon(p, o, poseAt(time, shotTimes));
    },
    draw(p, time) {
      base.draw(p);
      // brass casings: one per shot, out of the ejection port and bouncing on the floor below
      for (const s of shotTimes) {
        const age = time - (s + (shell.delay ?? 0.42));
        if (age > 0 && age < shell.life) {
          const k = casing(shell.x, shell.y, shell.vx, shell.vy, shell.va, age, shell.g ?? 850, shell.floor ?? 11, shell.bounce ?? 0.35, shell.a0 ?? 0.4);
          drawCasing(p, k, B, clamp((shell.life - age) / 0.25));
        }
      }
    },
  };
}
