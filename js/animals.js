/* Glyph Garden — animals: the creatures, their shapes, motion and click reactions
   Loaded in order: engine.js → animals.js → app.js (plain scripts sharing one global scope). */
/* ---------- the animals ---------- */
const ANIMALS = {
  minnow: {
    name: 'Minnow', swatch: [120, 200, 255], trail: [120, 200, 255], scale: 1.1, area: 16000, speed: 130, reach: .58, max: 140,
    defaults: { range: 320, spread: .15, farthest: .3, farBias: 1.4, grip: 3, separation: 260, trail: .8, trailFade: 1.6, shimmer: .6, sparkle: .22, tailBeat: 1, schooling: 1.2, meander: .6 },
    controls: [['SWIMMING', [{ k: 'tailBeat', l: 'Tail beat', min: .2, max: 3, step: .05 }, { k: 'schooling', l: 'Schooling', min: 0, max: 3, step: .05 }, { k: 'meander', l: 'Meander', min: 0, max: 3, step: .05 }]], ['FEEDING', [{ k: 'range', l: 'Food range', min: 50, max: 900, step: 10 }]]],
    update(a, dt) {
      const sp = cruise(a); begin();
      a.wob += (Math.random() - .5) * dt * 6 * T.meander; a.wob *= Math.pow(.5, dt);
      steer(a, flow() + a.bias * T.spread + a.wob * .6, sp, T.grip);
      if (T.schooling > 0) {
        let sx = 0, sy = 0, n = 0; const R = a.span * 2.6;
        for (const b of creatures) { if (b === a) continue; const dx = b.x - a.x, dy = b.y - a.y; if (dx * dx + dy * dy < R * R && Math.abs(b.depth - a.depth) < .25) { sx += b.vx; sy += b.vy; n++; } }
        if (n) { acc.x += (sx / n - a.vx) * T.schooling * 1.6; acc.y += (sy / n - a.vy) * T.schooling * 1.6; }
      }
      feed(a, T.range, cruise(a));
      separate(a); cursor(a, .9);
      const v = move(a, dt, sp * 1.7); face(a, dt, 6);
      a.phase += dt * (5 + v / Math.max(1, sp) * 6) * T.tailBeat; a.rot = a.heading;
      if (Math.random() < dt * 1.5) shed(a.x - Math.cos(a.heading) * a.span * .45, a.y - Math.sin(a.heading) * a.span * .45, .7);
    },
    tap(x, y) { dropFood(x, y); },
    shape(a, u, v) {
      if (eyeAt(a, u, v, .36, .065, .03, 0, 1)) return true;
      if (u < -.53 || u > .5) return false;
      const tt = .5 - u, vb = v - Math.sin(a.phase - tt * 4.2) * .055 * T.tailBeat * tt * tt * 1.5, av = Math.abs(vb);
      if (u > -.3) {
        const t = (u + .3) / .8, hw = .15 * Math.pow(Math.sin(Math.PI * Math.min(1, t * .93 + .07)), .55);
        if (av > hw) { // pectoral fins
          if (u > .1 && u < .22 && av < hw + .06 * (.22 - u) / .12) return mat(140, 190, 215, K.GHOST, null, .2);
          return false;
        }
        const rel = av / hw;
        if (u > .33 && u < .42 && Math.abs(rel - .55) < .3) return mat(12, 16, 26, K.MARK);
        if (rel < .32) return mat(40, 92, 128, K.BODY);
        if (rel < .62) return mat(140, 200, 230, K.SHINE);
        return mat(205, 228, 242, K.SHINE);
      }
      const d = -.3 - u, hw = .025 + d * .55;
      if (av > hw) return false;
      if (u < -.43 && av < (-.43 - u) * 1.7) return false;
      return mat(105, 155, 190, K.BODY);
    }
  },

  manta: {
    name: 'Manta', swatch: [80, 120, 255], trail: [90, 140, 255], scale: 1.7, area: 140000, speed: 55, reach: 1.0, max: 14,
    defaults: { range: 320, farthest: .25, farBias: 1.8, grip: 1.2, separation: 500, trail: 1.2, trailFade: .7, shimmer: .45, flapRate: 1, flapAmp: 1, glide: 1.2 },
    controls: [['GLIDING', [{ k: 'flapRate', l: 'Flap rate', min: .2, max: 3, step: .05 }, { k: 'flapAmp', l: 'Wing swing', min: 0, max: 2, step: .05 }, { k: 'glide', l: 'Glide', min: 0, max: 4, step: .05 }]], ['FEEDING', [{ k: 'range', l: 'Plankton range', min: 50, max: 900, step: 10 }]]],
    update(a, dt) {
      if (time > a.glideUntil && Math.random() < dt * T.glide * .1) a.glideUntil = time + rand(1.5, 3.5);
      a.amp += ((time < a.glideUntil ? .08 : 1) - a.amp) * Math.min(1, dt * 1.5);
      a.phase += dt * 1.6 * T.flapRate;
      const sp = cruise(a), thrust = .6 + .65 * Math.max(0, Math.sin(a.phase - .6)) * a.amp + (1 - a.amp) * .35;
      begin(); steer(a, flow() + a.bias * T.spread + Math.sin(time * .2 + a.bias * 5) * .25, sp * thrust, T.grip * .6);
      feed(a, T.range, cruise(a));
      separate(a); cursor(a, .3); move(a, dt, sp * 1.6); face(a, dt, 1.2); a.rot = a.heading;
      if (Math.random() < dt * 2) {
        const sd = Math.random() < .5 ? 1 : -1, c = Math.cos(a.heading), s = Math.sin(a.heading), L = a.span * .55;
        shed(a.x - c * a.span * .15 - s * sd * L, a.y - s * a.span * .15 + c * sd * L, .5);
      }
    },
    tap(x, y) { dropFood(x, y); },
    shape(a, u, v) {
      if (eyeAt(a, u, v, .25, .13, .032, 0, 1)) return true;
      const f = Math.sin(a.phase) * a.amp * T.flapAmp, av = Math.abs(v);
      if (u < -.27) {
        if (u < -1) return false;
        const tv = v - Math.sin(a.phase * .8 + u * 5) * .05 * (-.27 - u);
        return Math.abs(tv) < .012 + (u + 1) * .008 ? mat(80, 105, 180, K.INK, '-~') : false;
      }
      if (u > .29) return (sq((u - .36) / .075) + sq((av - .085) / .03) < 1) ? mat(55, 85, 185, K.BODY) : false;
      const Wd = .6 * (1 + .1 * f), rw = av / Wd;
      const ua = u + .16 * rw * rw * (1 + .5 * f) - .05 * f * rw * rw * rw;
      const t = (ua + .28) / .58; if (t <= 0 || t >= 1) return false;
      const s = t < .42 ? t / .42 * .5 : .5 + (t - .42) / .58 * .5;
      const hw = Wd * Math.pow(Math.sin(Math.PI * s), .6);
      if (av > hw) return false;
      const rel = av / hw, sh = 1 + .22 * f * rel;
      if (sq((u - .04) / .12) + sq((av - .17) / .085) < 1) return mat(205, 220, 248, K.BRIGHT);
      if (av < .03 && u > -.24) return mat(28, 40, 96, K.BODY);
      if (hash3(Math.floor(u * 30), Math.floor(av * 30), a.id) < .05 && rel < .8) return mat(20, 26, 62, K.MARK);
      if (rel > .8) return mat(85 * sh, 125 * sh, 235 * sh, K.SHINE);
      return mat(44 * sh, 64 * sh, 155 * sh, K.SHINE);
    }
  },

  turtle: {
    name: 'Turtle', swatch: [90, 210, 150], trail: [140, 230, 200], scale: 1.15, area: 28000, speed: 42, reach: .68, max: 55,
    defaults: { range: 320, farthest: .3, grip: 1.5, separation: 260, trail: .7, trailFade: 1.2, shimmer: .3, strokeRate: 1, power: 1 },
    controls: [['PADDLING', [{ k: 'strokeRate', l: 'Stroke rate', min: .2, max: 3, step: .05 }, { k: 'power', l: 'Stroke power', min: .2, max: 2, step: .05 }]], ['FEEDING', [{ k: 'range', l: 'Sea-grass range', min: 50, max: 900, step: 10 }]]],
    update(a, dt) {
      a.phase += dt * 1.8 * T.strokeRate;
      const sp = cruise(a), thrust = .3 + 1.1 * T.power * sq(Math.max(0, Math.sin(a.phase)));
      begin(); steer(a, flow() + a.bias * T.spread + Math.sin(time * .15 + a.bias * 4) * .2, sp * thrust, T.grip);
      feed(a, T.range, cruise(a));
      separate(a); cursor(a, .35); move(a, dt, sp * 2); face(a, dt, 1.4); a.rot = a.heading;
      if (Math.random() < dt * 1.2) shed(a.x - Math.cos(a.heading) * a.span * .3, a.y - Math.sin(a.heading) * a.span * .3, .6);
    },
    tap(x, y) { dropFood(x, y); },
    shape(a, u, v) {
      if (eyeAt(a, u, v, .37, .042, .026, 0, 1)) return true;
      const av = Math.abs(v), sd = v < 0 ? -1 : 1, st = Math.sin(a.phase), g = st * .7 * T.power;
      const e = sq(u / .27) + sq(v / .215);
      if (e < 1) {
        if (e > .78) return mat(100, 74, 32, K.BODY);
        const seamL = Math.abs(av - .075) < .012;
        const seamX = av < .075 ? (Math.abs(u - .1) < .011 || Math.abs(u + .02) < .011 || Math.abs(u + .14) < .011) : (Math.abs(u - .04) < .011 || Math.abs(u + .09) < .011);
        if (seamL || seamX) return mat(52, 38, 16, K.MARK);
        const gl = 1 - e; return mat(150 + 60 * gl, 104 + 46 * gl, 42 + 14 * gl, K.SHINE);
      }
      const skin = hash3(Math.floor(u * 45), Math.floor(v * 45), 9) < .3 ? .78 : 1;
      if (sq((u - .34) / .085) + sq(v / .065) < 1) {
        if (Math.abs(av - .04) < .015 && Math.abs(u - .37) < .015) return mat(18, 22, 14, K.MARK);
        return mat(125 * skin, 155 * skin, 98 * skin, K.BODY);
      }
      if (u > .22 && u < .3 && av < .045) return mat(112, 140, 90, K.BODY);
      const ang = sd * (Math.PI / 2 + .35 - g), dx = Math.cos(ang), dy = Math.sin(ang);
      const ox = u - .12, oy = v - sd * .15, al = ox * dx + oy * dy, pp = Math.abs(-ox * dy + oy * dx);
      if (al > -.02 && al < .36 && pp < .055 * (1 - Math.max(0, al) / .36 * .75)) return mat(118 * skin, 148 * skin, 96 * skin, K.BODY);
      const ang2 = sd * (Math.PI * .8 + st * .2), dx2 = Math.cos(ang2), dy2 = Math.sin(ang2);
      const ox2 = u + .2, oy2 = v - sd * .12, al2 = ox2 * dx2 + oy2 * dy2, pp2 = Math.abs(-ox2 * dy2 + oy2 * dx2);
      if (al2 > 0 && al2 < .14 && pp2 < .035) return mat(110 * skin, 140 * skin, 90 * skin, K.BODY);
      return false;
    }
  },

  orca: {
    name: 'Orca', swatch: [225, 230, 240], trail: [170, 200, 255], scale: 2.2, area: 150000, speed: 75, reach: .64, max: 10,
    defaults: { farthest: .3, grip: 1.3, separation: 500, trail: 1, trailFade: .9, shimmer: .45, sparkle: .1, kick: 1, roll: 1 },
    controls: [['SWIMMING', [{ k: 'kick', l: 'Tail kick', min: .2, max: 3, step: .05 }, { k: 'roll', l: 'Porpoising', min: 0, max: 3, step: .05 }]]],
    update(a, dt) {
      a.phase += dt * 2.4 * T.kick; a.phase2 += dt;
      const sp = cruise(a); begin();
      steer(a, flow() + a.bias * T.spread + Math.sin(a.phase2 * .5 + a.bias * 4) * .35 * T.roll, sp * (.75 + .35 * Math.max(0, Math.sin(a.phase))), T.grip);
      separate(a); cursor(a, .3); move(a, dt, sp * 1.8);
      sideFace(a, dt, a.vx < -2 ? -1 : a.vx > 2 ? 1 : (a.face < 0 ? -1 : 1));
      const pitch = clamp(Math.atan2(a.vy, Math.abs(a.vx) + 1), -.6, .6);
      a.rot += (pitch * (a.face < 0 ? -1 : 1) - a.rot) * Math.min(1, dt * 3);
      if (Math.random() < dt * 2) shed(a.x - (a.face < 0 ? -1 : 1) * a.span * .45, a.y, .6);
    },
    tap(x, y) { startle(x, y, .7); },
    shape(a, u, v) {
      if (eyeAt(a, u, v, .36, -.025, .024, 0, 0)) return true;
      if (u < -.62 || u > .52) return false;
      const tt = .5 - u, vb = v - Math.sin(a.phase - tt * 3) * .035 * T.kick * tt * tt;
      if (u < -.4) {
        const d = -.4 - u;
        return (Math.abs(vb) < .02 + d * .5 && !(u < -.55 && Math.abs(vb) < (-.55 - u) * 1.2)) ? mat(58, 70, 100, K.SHINE) : false;
      }
      const t = (u + .4) / .92, prof = Math.pow(Math.sin(Math.PI * clamp(t * .92 + .08, 0, 1)), .55);
      const top = -.13 * prof, bot = .11 * prof;
      if (vb < top || vb > bot) {
        if (triIn(u, vb, -.08, -.1, .13, -.1, -.06, -.37)) return mat(55, 66, 96, K.SHINE);
        if (triIn(u, vb, .12, .06, .24, .08, .06, .2)) return mat(60, 72, 102, K.BODY);
        return false;
      }
      if (sq((u - .3) / .07) + sq((vb + .045) / .03) < 1) return mat(240, 244, 250, K.BRIGHT);
      if (vb > bot * .25 && u > -.15) return mat(232, 236, 242, K.BODY);
      if (u > -.2 && u < 0 && vb < top * .45) return mat(125, 132, 150, K.SHINE);
      return mat(58, 70, 100, K.SHINE);
    }
  },

  swallow: {
    name: 'Swallow', swatch: [80, 120, 235], trail: [150, 180, 255], scale: 1.3, area: 30000, speed: 180, reach: .6, max: 70,
    defaults: { farthest: .3, grip: 2.2, separation: 280, trail: .4, trailFade: 2.2, shimmer: .55, sparkle: .15, flapRate: 1, glide: 1, flocking: 1.2 },
    controls: [['FLIGHT', [{ k: 'flapRate', l: 'Flap rate', min: .2, max: 3, step: .05 }, { k: 'glide', l: 'Glide', min: 0, max: 4, step: .05 }, { k: 'flocking', l: 'Flocking', min: 0, max: 3, step: .05 }]]],
    update(a, dt) {
      if (time > a.glideUntil && Math.random() < dt * T.glide * .25) a.glideUntil = time + rand(.4, 1.4);
      a.amp += ((time < a.glideUntil ? 0 : 1) - a.amp) * Math.min(1, dt * 5);
      a.phase += dt * 14 * T.flapRate * (.3 + .7 * a.amp);
      a.wob += (Math.random() - .5) * dt * 3; a.wob *= Math.pow(.5, dt);
      const sp = cruise(a); begin();
      steer(a, flow() + a.bias * T.spread + a.wob + Math.sin(time * .4 + a.bias) * .3, sp * (.9 + .2 * a.amp), T.grip);
      if (T.flocking > 0) {
        let sx = 0, sy = 0, n = 0; const R = a.span * 3;
        for (const b of creatures) { if (b === a) continue; const dx = b.x - a.x, dy = b.y - a.y; if (dx * dx + dy * dy < R * R && Math.abs(b.depth - a.depth) < .25) { sx += b.vx; sy += b.vy; n++; } }
        if (n) { acc.x += (sx / n - a.vx) * T.flocking * 1.4; acc.y += (sy / n - a.vy) * T.flocking * 1.4; }
      }
      separate(a); cursor(a, .8); move(a, dt, sp * 1.8); face(a, dt, 4); a.rot = a.heading;
    },
    tap(x, y) { startle(x, y, 1.3); },
    shape(a, u, v) {
      if (eyeAt(a, u, v, .21, .035, .024, 0, 1)) return true;
      const av = Math.abs(v), f = a.amp * Math.cos(a.phase) + (1 - a.amp), span = .55 * (.55 + .45 * f);
      if (sq((u - .05) / .2) + sq(v / .055) < 1) return u > .17 ? mat(205, 92, 52, K.SHINE) : mat(38, 64, 142, K.SHINE);
      if (u < -.12 && u > -.5) {
        const d = -.12 - u, hw = .03 + d * .35;
        if (av < hw && (u > -.22 || av > (d - .1) * .55)) return mat(28, 44, 100, K.BODY);
      }
      if (av > .03 && av < span) {
        const tn = av / span, lead = .1 - .32 * tn * tn, trail = lead - (.13 * (1 - tn) + .02);
        if (u < lead && u > trail) return tn > .7 ? mat(24, 34, 82, K.BODY) : mat(44, 68, 150, K.SHINE);
      }
      return false;
    }
  },

  snake: {
    name: 'Snake', swatch: [110, 200, 90], trail: [150, 220, 120], scale: 1.8, area: 100000, speed: 55, reach: 1.0, max: 12,
    defaults: { farthest: .35, grip: 1.6, separation: 500, trail: .6, trailFade: 1, shimmer: .5, sparkle: .12, slither: 1, wave: 1 },
    controls: [['SLITHER', [{ k: 'slither', l: 'Slither speed', min: .2, max: 3, step: .05 }, { k: 'wave', l: 'Wave size', min: 0, max: 2, step: .05 }]]],
    update(a, dt) {
      const sp = cruise(a);
      a.phase += dt * (2 + 3 * Math.hypot(a.vx, a.vy) / Math.max(1, sp)) * T.slither;
      begin(); steer(a, flow() + a.bias * T.spread + Math.sin(time * .25 + a.bias * 5) * .4, sp, T.grip);
      separate(a); cursor(a, .5); move(a, dt, sp * 2.2); face(a, dt, 1.6); a.rot = a.heading;
      a.timer -= dt; if (a.timer < -.4) a.timer = rand(1, 3);
    },
    tap(x, y) { startle(x, y, .9); },
    shape(a, u, v) {
      if (eyeAt(a, u, v, .29, .035, .024, 1, 1)) return true;
      if (u < -.95 || u > .45) return false;
      const s = .3 - u;
      if (u > .18) {
        if (sq((u - .25) / .1) + sq(v / .065) < 1) {
          if (Math.abs(Math.abs(v) - .035) < .014 && Math.abs(u - .29) < .015) return mat(240, 210, 60, K.GLOW, 'o');
          return mat(84, 170, 72, K.SHINE);
        }
        if (a.timer < 0 && u > .34 && Math.abs(v) < .01 + (u > .41 ? (u - .41) * .5 : 0)) return mat(235, 55, 65, K.INK, '-<');
        return false;
      }
      const vb = v - Math.sin(a.phase + s * 7) * .07 * T.wave * Math.min(1, s * 2.2);
      const hw = .07 * (1 - sq(clamp(s / 1.25, 0, 1))) + .008, rel = Math.abs(vb) / hw;
      if (rel > 1) return false;
      if (rel < Math.abs(((s * 12) % 2) - 1) * .8) return mat(30, 88, 40, K.BODY);
      if (rel > .75) return mat(195, 212, 95, K.BODY);
      return mat(82, 162, 72, K.SHINE);
    }
  },

  penguin: {
    name: 'Penguin', swatch: [240, 240, 250], trail: [190, 225, 255], scale: 1.6, area: 50000, speed: 150, reach: .56, max: 30,
    defaults: { range: 320, farthest: .3, grip: 2, separation: 320, trail: 1.4, trailFade: 1.3, shimmer: .35, sparkle: .12, strokeRate: 1, agility: 1 },
    controls: [['SWIMMING', [{ k: 'strokeRate', l: 'Stroke rate', min: .2, max: 3, step: .05 }, { k: 'agility', l: 'Agility', min: 0, max: 3, step: .05 }]], ['FEEDING', [{ k: 'range', l: 'Fish range', min: 50, max: 900, step: 10 }]]],
    update(a, dt) {
      a.phase += dt * 10 * T.strokeRate; a.wob += (Math.random() - .5) * dt * 4 * T.agility; a.wob *= Math.pow(.4, dt);
      const sp = cruise(a); begin();
      steer(a, flow() + a.bias * T.spread + a.wob * .8, sp * (.7 + .6 * Math.max(0, Math.sin(a.phase))), T.grip * (.8 + .4 * T.agility));
      feed(a, T.range, cruise(a));
      separate(a); cursor(a, .6); move(a, dt, sp * 1.8); sideTurn(a, dt); pitch(a, dt, 1.4);
      if (Math.random() < dt * 6) { const f = fdir(a); shed(a.x - f * a.span * .38 + rand(-4, 4), a.y + rand(-4, 4), .5); }
    },
    tap(x, y) { dropFood(x, y); },
    shape(a, u, v) {
      if (eyeAt(a, u, v, .27, -.035, .026, 0, 0)) return true;
      if (seg(u, v, .36, -.02, .47, 0) < .018) return mat(235, 150, 40, K.BODY);
      const fa = Math.PI * .88 + Math.sin(a.phase) * .9;
      if (seg(u, v, .08, -.01, .08 + Math.cos(fa) * .27, -.01 + Math.sin(fa) * .27) < .028) return mat(40, 46, 64, K.SHINE);
      if (u < -.33 && u > -.44 && Math.abs(v - .02) < .03) return mat(235, 140, 60, K.BODY);
      if (sq(u / .37) + sq(v / .12) > 1) return false;
      if (sq((u - .27) / .022) + sq((v + .035) / .022) < 1) return mat(10, 10, 14, K.MARK);
      if (u > .18 && u < .3 && v > -.02 && v < .05) return mat(255, 195, 70, K.SHINE);
      if (v > .015 - .03 * (u / .37)) return mat(240, 242, 248, K.BODY);
      return mat(40, 46, 66, K.SHINE);
    }
  },

  dragon: {
    name: 'Dragon', swatch: [60, 210, 180], trail: [255, 170, 80], scale: 2.4, area: 220000, speed: 80, reach: 1.0, max: 5,
    defaults: { farthest: .4, grip: 1.1, separation: 600, trail: 1, trailFade: 1, shimmer: .7, sparkle: .25, undulate: 1, wingbeat: 1 },
    controls: [['FLIGHT', [{ k: 'undulate', l: 'Undulation', min: 0, max: 2, step: .05 }, { k: 'wingbeat', l: 'Wingbeat', min: .2, max: 3, step: .05 }]]],
    update(a, dt) {
      a.phase += dt * (2.2 * T.undulate + .5); a.phase2 += dt * 3 * T.wingbeat; const sp = cruise(a); begin();
      steer(a, flow() + a.bias * T.spread + Math.sin(time * .2 + a.bias * 5) * .4, sp, T.grip);
      separate(a); cursor(a, .2); move(a, dt, sp * 2); face(a, dt, 1.2); a.rot = a.heading;
      if (Math.random() < dt * 3) shed(a.x + Math.cos(a.heading) * a.span * .42, a.y + Math.sin(a.heading) * a.span * .42, .5);
    },
    tap(x, y) {
      stamp(x, y, 8, 1.6);
      for (const a of creatures) if (Math.hypot(a.x - x, a.y - y) < 500)
        for (let i = 0; i < 8; i++) shed(a.x + Math.cos(a.heading) * a.span * (.45 + i * .05) + rand(-8, 8), a.y + Math.sin(a.heading) * a.span * (.45 + i * .05) + rand(-8, 8), 1.4);
    },
    shape(a, u, v) {
      if (eyeAt(a, u, v, .39, .03, .024, 1, 1)) return true;
      if (u < -.98 || u > .48) return false;
      const s = .36 - u, av0 = Math.abs(v);
      if (u > .3) {
        if (sq((u - .37) / .09) + sq(v / .055) < 1) {
          if (Math.abs(av0 - .03) < .014 && Math.abs(u - .39) < .016) return mat(255, 210, 60, K.GLOW, 'o');
          return mat(50, 195, 165, K.SHINE);
        }
        return seg(u, av0, .33, .04, .24, .1) < .014 ? mat(240, 200, 90, K.BODY) : false;
      }
      const vb = v - Math.sin(a.phase + s * 5) * .08 * T.undulate * Math.min(1, s * 1.5), av = Math.abs(vb);
      const hw = .075 * (1 - sq(clamp(s / 1.34, 0, 1))) + .01;
      if (av < hw) {
        if (av / hw > .72) return mat(240, 200, 80, K.BRIGHT);
        return hash3(Math.floor(s * 40), Math.floor(vb * 60), a.id) < .25 ? mat(25, 120, 110, K.BODY) : mat(45, 190, 165, K.SHINE);
      }
      const f = Math.cos(a.phase2), span = .58 * (.55 + .45 * f);
      if (u < .18 && u > -.2 && av < span) {
        const tn = av / span, lead = .16 - .12 * tn, trail = lead - .3 * (1 - tn * .7);
        if (u < lead && u > trail) return (((u - trail) / (lead - trail) * 4) % 1 < .14) ? mat(255, 140, 90, K.BODY) : mat(190, 45, 70, K.SHINE);
      }
      if (seg(u, av, .05, hw, 0, hw + .07) < .012 || seg(u, av, -.45, hw, -.5, hw + .06) < .012) return mat(40, 160, 140, K.INK, '/');
      return false;
    }
  },

};
const FOX_LEGS = [[.14, 0], [.1, Math.PI], [-.13, Math.PI * .5], [-.17, Math.PI * 1.5]];
const fdir = a => a.face < 0 ? -1 : 1;
function seg(u, v, x1, y1, x2, y2) { const ex = x2 - x1, ey = y2 - y1, L = ex * ex + ey * ey || 1, t = clamp(((u - x1) * ex + (v - y1) * ey) / L, 0, 1); return Math.hypot(u - x1 - ex * t, v - y1 - ey * t); }
function sideTurn(a, dt) { sideFace(a, dt, a.vx < -3 ? -1 : a.vx > 3 ? 1 : fdir(a)); }
function pitch(a, dt, k = 1) { const p = clamp(Math.atan2(a.vy, Math.abs(a.vx) + 1), -.6, .6) * k; a.rot += (p * fdir(a) - a.rot) * Math.min(1, dt * 3); }
function flockAlign(a, str, R) {
  if (str <= 0) return; let sx = 0, sy = 0, cx = 0, cy = 0, n = 0;
  for (const b of creatures) { if (b === a) continue; const dx = b.x - a.x, dy = b.y - a.y; if (dx * dx + dy * dy < R * R && Math.abs(b.depth - a.depth) < .25) { sx += b.vx; sy += b.vy; cx += dx; cy += dy; n++; } }
  if (n) { acc.x += (sx / n - a.vx) * str * 1.4 + cx / n * str * .6; acc.y += (sy / n - a.vy) * str * 1.4 + cy / n * str * .6; }
}
const HSV = [0, 0, 0];
function hsv(h, s, v) { h = ((h % 360) + 360) % 360 / 60; const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
  const r = [v, q, p, p, t, v][i], g = [t, v, v, q, p, p][i], b = [p, p, t, v, v, q][i]; return [r * 255, g * 255, b * 255]; }
function dropFood(x, y, n = 10) {
  stamp(x, y, 4, .8);
  for (let i = 0; i < n; i++) items.push({ type: 'food', x: x + rand(-34, 34), y: y + rand(-22, 22), vy: rand(6, 16), born: time, life: 18, seed: Math.random() });
}
/* if food is within range: override steering toward the nearest pellet and eat it on contact */
function feed(a, range, sp) {
  const fd = nearest('food', a, range); if (!fd) return false;
  const dx = fd.x - a.x, dy = fd.y - a.y, d = Math.hypot(dx, dy);
  acc.x *= .2; acc.y *= .2; steer(a, Math.atan2(dy, dx), Math.max(sp * 1.9, 45), 4);
  if (d < a.span * .22 + 6) { fd.life = 0; stamp(fd.x, fd.y, 2, .9); }
  return true;
}
/* shared eye: dark socket + bright 'o' (or a gold glow for reptiles), never smaller than ~one cell
   so it stays readable at any size; both=1 mirrors it to the other side for top-down animals */
function eyeAt(a, u, v, cx, cy, r, glow, both) {
  const R = Math.max(r, .62 * cw / a.span), vv = both ? Math.abs(v) : v, d = Math.hypot(u - cx, vv - cy);
  if (d > R) return false;
  if (glow) return mat(255, 210, 70, K.GLOW, 'o');
  if (FX.night) return mat(140, 235, 255, K.GLOW, 'o');
  if (d < R * .45 && u > cx && R > 1.2 * cw / a.span) return mat(250, 252, 255, K.BRIGHT, '.');
  return mat(14, 14, 20, K.BRIGHT, 'o');
}
function triIn(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by), d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy), d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
const SH = [[.05, -.37, .08], [.1, -.27, .1], [.115, -.15, .115], [.09, -.025, .115], [.04, .1, .1], [-.01, .2, .08], [-.025, .3, .06], [.01, .375, .045], [.07, .425, .035], [.115, .39, .028], [.095, .34, .022]];

/* props drawn by the same rasterizer */
function flowerShape(o, u, v) {
  if (v > .1 && v < .95 && Math.abs(u - Math.sin(v * 3) * .04) < .025) return mat(70, 175, 92, K.BODY);
  if (sq((u + .13) / .14) + sq((v - .5) / .05) < 1) return mat(80, 190, 100, K.SHINE);
  const r = Math.hypot(u, v), ang = Math.atan2(v, u) + o.seed * 6;
  if (r < .1) return mat(255, 212, 80, K.BRIGHT);
  if (r < .18 * (.6 + .4 * Math.abs(Math.cos(2.5 * ang)))) return mat(255, 160, 205, K.SHINE);
  if (r < .34 * (.55 + .45 * Math.abs(Math.cos(2.5 * ang)))) return mat(250, 85, 160, K.SHINE);
  return false;
}
function lightShape(o, u, v) {
  const r = Math.hypot(u, v), p = .8 + .2 * Math.sin(time * 3);
  if (r < .07) return mat(255, 245, 170, K.GLOW, '@');
  if (r < .5 * p) { const k = 1 - r / (.5 * p); return mat(40 + 215 * k, 40 + 200 * k, 10 + 110 * k, K.INK, ".:'*"); }
  return false;
}
