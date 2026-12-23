/* arpity.me: no libraries. One loop moves everything, and it sleeps when nothing moves. */
(function () {
    'use strict';

    const root = document.documentElement;
    const $ = (selector, scope) => (scope || document).querySelector(selector);
    const $$ = (selector, scope) => Array.from((scope || document).querySelectorAll(selector));
    const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const SVG = 'http://www.w3.org/2000/svg';

    root.classList.add('js');

    /* ------------------------------------------------------------------
       The wire. It hangs in spans between pins, each span a parabola:
           y(u) = pin + (sag + ripple) * 4u(1 - u)
       Letters and prints are pendulums tied to it. The page's vertical
       scroll slides the whole track sideways.
    ------------------------------------------------------------------ */
    const wire = (function () {
        const scene = $('.scene'), stage = $('.stage'), track = $('.track'), svg = $('.wire');
        const paths = [$('.wire-base'), $('.wire-live')];
        const pinsPath = $('.wire-pins'), head = $('.wire-head'), lit = $('#live-part rect');
        const title = $('h1'), glyphs = $$('.glyph'), prints = $$('.print');
        let W = 0, H = 0, top = 0, length = 0, pinY = 0, sceneTop = 0;
        let current = 0, target = 0, speed = 0;
        let spans = [], items = [], live = false, dropped = false;

        // Where each letter is tied: x as a share of its width, y as a share of the font size below its own top
        const TIES = { A: [0.5, 0], r: [0.24, 0], p: [0.2, 0], i: [0.5, 0], t: [0.42, 0], Y: [0.5, 0.36], a: [0.5, 0], d: [0.83, 0], v: [0.5, 0.36] };

        const threads = glyphs.map((glyph) => {
            const thread = document.createElement('span');
            thread.className = 'thread';
            return thread;
        });
        const hangers = prints.map((print) => {
            const hanger = document.createElementNS(SVG, 'svg');
            hanger.setAttribute('aria-hidden', 'true');
            const lines = document.createElementNS(SVG, 'path');
            const ring = document.createElementNS(SVG, 'circle');
            ring.setAttribute('r', '5');
            hanger.append(lines, ring);
            // The cable in each photo starts up here, on the wire
            if ($('img', print)) ring.before(...['feed', 'feed feed-live'].map((name) => {
                const cable = document.createElementNS(SVG, 'path');
                cable.setAttribute('class', name);
                cable.setAttribute('pathLength', '1');
                return cable;
            }));
            return hanger;
        });

        function spanAt(x) { return spans.find((span) => x <= span.to) || spans[spans.length - 1]; }
        function curve(span, x) {
            const u = clamp((x - span.from) / (span.to - span.from), 0, 1);
            return 4 * u * (1 - u);
        }

        function measure() {
            W = stage.clientWidth;
            H = stage.clientHeight;
            pinY = Math.max(H * 0.115, 76);
            const intro = $('.intro').offsetWidth;

            spans = [{ from: -W * 0.06, to: intro, sag: H * 0.07 }];
            prints.forEach((print, i) => {
                const from = spans[spans.length - 1].to;
                spans.push({ from, to: from + print.offsetWidth, sag: H * (i === prints.length - 1 ? 0.05 : 0.065) });
            });
            spans.forEach((span) => { span.ripple = 0; span.pull = 0; });
            const end = spans[spans.length - 1].to;
            spans.push({ from: end, to: end + W * 0.5, sag: H * 0.04, ripple: 0, pull: 0 });

            const old = items;
            items = [];
            const size = parseFloat(getComputedStyle(title).fontSize);
            const ink = document.createElement('canvas').getContext('2d');
            ink.font = '800 ' + size + "px 'Plus Jakarta Sans', system-ui, sans-serif";
            const line = ink.measureText('A');
            glyphs.forEach((glyph, i) => {
                const letter = glyph.textContent;
                const box = ink.measureText(letter);
                const tie = TIES[letter] || [0.5, 0];
                // baseline inside a line box of 1em
                const baseline = (size + line.fontBoundingBoxAscent - line.fontBoundingBoxDescent) / 2;
                const x = glyph.offsetWidth * tie[0];
                const y = baseline - box.actualBoundingBoxAscent + tie[1] * size + 2;
                const left = title.offsetLeft + glyph.offsetLeft + x;
                const span = spanAt(left);
                const rest = pinY + span.sag * curve(span, left);
                const drop = title.offsetTop + glyph.offsetTop + y - rest;
                threads[i].style.cssText = `left:${x}px;top:${y - drop}px;height:${drop}px`;
                glyph.style.transformOrigin = `${x}px ${y - drop}px`;
                items.push({ node: glyph, x: left, span, share: curve(span, left), stiff: 70, damp: 2.6, lean: 0.00011, reach: glyph.offsetWidth / 2 });
            });
            prints.forEach((print, i) => {
                const hang = $('.hang', print);
                const x = spans[i + 1].from + hang.offsetLeft + hang.offsetWidth / 2;
                const span = spans[i + 1];
                const rest = pinY + span.sag * curve(span, x);
                const drop = hang.offsetTop - rest;
                const wide = hang.offsetWidth, inset = Math.min(wide * 0.08, 28);
                hangers[i].style.height = drop + 'px';
                hangers[i].firstChild.setAttribute('d', `M${inset} ${drop}L${wide / 2} 0L${wide - inset} ${drop}`);
                hangers[i].lastChild.setAttribute('cx', wide / 2);
                hangers[i].lastChild.setAttribute('cy', 0);
                hang.style.transformOrigin = `50% ${-drop}px`;
                // In the photos the cable enters at the top centre and is 1.8% of their height thick
                const image = $('img', hang), feeds = $$('.feed', hangers[i]);
                const shape = image ? image.getAttribute('height') / image.getAttribute('width') : 0;
                const thick = image ? Math.max(image.offsetHeight, image.offsetWidth * shape) * 0.018 : 0;
                feeds.forEach((cable) => { cable.style.strokeWidth = thick.toFixed(2); });
                const signs = $$('.sign', hang).map((node) => ({ node, tall: node.offsetHeight, angle: 0, turn: 0 }));
                items.push({ node: hang, print, signs, image, feeds, drop, x, span, share: curve(span, x), stiff: 36, damp: 3.2, lean: 0.00006, reach: wide / 2 });
            });
            items.forEach((item, i) => {
                const before = old[i];
                item.angle = before ? before.angle : 0;
                item.turn = before ? before.turn : 0;
                item.lift = before ? before.lift : 0;
                item.rise = before ? before.rise : 0;
                item.wait = before ? before.wait : 0;
            });

            length = Math.max(0, end - W);
            scene.style.height = H + length + 'px';
            top = scene.getBoundingClientRect().top + scrollY;
            sceneTop = top;
            read();
            current = target;
        }

        function read() { target = clamp(scrollY - sceneTop, 0, length); }

        function drop() {
            // Everything falls in from above, letter by letter
            dropped = true;
            items.forEach((item, i) => {
                item.lift = -H * 0.95;
                item.wait = 0.08 + (i < glyphs.length ? i * 0.055 : 0.55 + (i - glyphs.length) * 0.12);
                item.angle = (i % 2 ? -1 : 1) * (item.print ? 0.1 : 0.2);
            });
        }

        function step(dt) {
            const before = current;
            current += (target - current) * (1 - Math.exp(-dt * 8.5));
            if (Math.abs(target - current) < 0.15) current = target;
            speed = (current - before) / dt;
            let busy = current !== target;

            spans.forEach((span) => {
                span.pull += (-190 * span.ripple - 4.2 * span.pull) * dt;
                span.ripple += span.pull * dt;
                if (Math.abs(span.ripple) > 0.08 || Math.abs(span.pull) > 1) busy = true;
                else span.ripple = span.pull = 0;
            });
            items.forEach((item) => {
                if (item.wait > 0) { item.wait -= dt; busy = true; return; }
                if (item.lift || item.rise) {
                    item.rise += (-95 * item.lift - 13 * item.rise) * dt;
                    const was = item.lift;
                    item.lift += item.rise * dt;
                    if (was < 0 && item.lift >= 0) item.span.pull += item.print ? 170 : 38;
                    if (Math.abs(item.lift) < 0.2 && Math.abs(item.rise) < 4) item.lift = item.rise = 0;
                    busy = true;
                }
                const lean = clamp(speed * item.lean, -0.2, 0.2);
                item.turn += (-item.stiff * (item.angle - lean) - item.damp * item.turn) * dt;
                item.angle = clamp(item.angle + item.turn * dt, -0.6, 0.6);
                if (Math.abs(item.angle) > 0.0006 || Math.abs(item.turn) > 0.004) busy = true;
                else item.angle = item.turn = 0;
                // Each smaller sign follows the one it is tied to, a little late
                (item.signs || []).reduce((above, sign) => {
                    sign.turn += (80 * (above.angle - sign.angle) - 4 * sign.turn) * dt;
                    sign.angle = clamp(sign.angle + sign.turn * dt, above.angle - 0.08, above.angle + 0.08);
                    if (Math.abs(sign.angle - above.angle) > 0.0006 || Math.abs(sign.turn) > 0.004) busy = true;
                    else { sign.angle = above.angle; sign.turn = 0; }
                    return sign;
                }, item);
            });
            return busy;
        }

        function draw() {
            track.style.transform = `translate3d(${-current}px,0,0)`;
            let line = '', pins = '';
            spans.forEach((span) => {
                const a = span.from - current, b = span.to - current;
                if (b < -40 || a > W + 40) return;
                const bend = pinY + 2 * (span.sag + span.ripple);
                line += `M${a.toFixed(1)} ${pinY}Q${((a + b) / 2).toFixed(1)} ${bend.toFixed(1)} ${b.toFixed(1)} ${pinY}`;
                pins += `M${(b - 6).toFixed(1)} ${pinY}a6 6 0 1 0 12 0a6 6 0 1 0-12 0`;
            });
            paths.forEach((path) => path.setAttribute('d', line));
            pinsPath.setAttribute('d', pins);

            // The signal runs ahead of the scroll and lights each print it reaches
            const share = length ? current / length : 0;
            const front = W * (0.1 + 0.85 * Math.min(1, share * 6));
            const x = current + front, span = spanAt(x);
            lit.setAttribute('width', front.toFixed(1));
            head.setAttribute('cx', front.toFixed(1));
            head.setAttribute('cy', (pinY + (span.sag + span.ripple) * curve(span, x)).toFixed(1));

            items.forEach((item) => {
                const place = item.x - current;
                if (item.print) item.print.classList.toggle('lit', place < front);
                if (place < -W * 0.6 || place > W * 1.6) return;
                const y = item.lift + item.span.ripple * item.share;
                item.node.style.transform = `translate3d(0,${y.toFixed(2)}px,0) rotate(${item.angle.toFixed(4)}rad)`;
                if (item.image) {
                    // The photo drifts inside its frame, and the cable above bends along
                    const drift = clamp(place / W - 0.5, -1, 1) * 0.05;
                    const from = item.reach.toFixed(1), to = (item.reach + drift * item.reach * 2.24).toFixed(1);
                    const cable = `M${from} 0C${from} ${(item.drop * 0.5).toFixed(1)} ${to} ${(item.drop * 0.5).toFixed(1)} ${to} ${(item.drop + 2).toFixed(1)}`;
                    item.image.style.transform = `translate3d(${(drift * 100).toFixed(2)}%,0,0)`;
                    item.feeds.forEach((feed) => feed.setAttribute('d', cable));
                }
                (item.signs || []).reduce((shift, sign) => {
                    const bend = sign.angle - item.angle;
                    sign.node.style.transform = `translate3d(${shift.toFixed(2)}px,0,0) rotate(${bend.toFixed(4)}rad)`;
                    return shift - Math.sin(bend) * sign.tall;
                }, 0);
            });
        }

        function goTo(x, smooth) {
            scrollTo({ top: sceneTop + clamp(x, 0, length), behavior: smooth && !still.matches ? 'smooth' : 'auto' });
        }
        function showPrint(print, smooth) {
            const item = items.find((entry) => entry.print === print);
            if (item) goTo(item.x - W / 2, smooth);
        }

        function start() {
            live = true;
            scene.classList.add('live');
            glyphs.forEach((glyph, i) => glyph.append(threads[i]));
            prints.forEach((print, i) => $('.hang', print).prepend(hangers[i]));
            measure();
            if (!dropped && scrollY < innerHeight * 0.5) drop();
            dropped = true;
            draw();
        }
        function stop() {
            live = false;
            scene.classList.remove('live');
            scene.style.height = '';
            track.style.transform = '';
            threads.concat(hangers).forEach((node) => node.remove());
            items.forEach((item) => {
                item.node.style.transform = '';
                if (item.image) item.image.style.transform = '';
                (item.signs || []).forEach((sign) => { sign.node.style.transform = ''; });
            });
            items = [];
        }
        function fit(again) {
            // Very short screens and reduced motion get the plain page
            const want = !still.matches && innerHeight >= 480;
            if (want && !live) start();
            else if (!want && live) stop();
            else if (live && (again || stage.clientWidth !== W || stage.clientHeight !== H)) { measure(); draw(); }
        }

        // Pointer: brushing a letter or a print swings it, crossing the wire plucks it
        let last = null, drag = null, moved = false;
        stage.addEventListener('pointermove', (event) => {
            if (!live || event.pointerType !== 'mouse') return;
            const x = event.clientX + current, y = event.clientY;
            if (drag) {
                const dx = event.clientX - drag.x;
                if (Math.abs(dx) > 5 && !moved) { moved = true; stage.classList.add('dragging'); }
                if (moved) scrollTo(0, clamp(drag.scroll - dx * 1.4, sceneTop, sceneTop + length));
            } else if (last) {
                const dx = clamp(x - last.x, -60, 60);
                items.forEach((item) => {
                    if (item.wait > 0 || Math.abs(x - item.x) > item.reach) return;
                    const box = item.node.getBoundingClientRect();
                    if (y > box.top && y < box.bottom) item.turn -= dx * (item.print ? 0.0022 : 0.016);
                });
                const span = spanAt(x), at = pinY + (span.sag + span.ripple) * curve(span, x);
                if ((last.y - at) * (y - at) < 0) span.pull += clamp((y - last.y) * 9, -260, 260);
                loop.wake();
            }
            last = { x, y };
        }, { passive: true });
        stage.addEventListener('pointerleave', () => { last = null; });
        stage.addEventListener('pointerdown', (event) => {
            moved = false;
            if (live && event.pointerType === 'mouse' && event.button === 0) drag = { x: event.clientX, scroll: scrollY };
        });
        addEventListener('pointerup', () => { drag = null; stage.classList.remove('dragging'); });
        stage.addEventListener('click', (event) => {
            if (moved) { event.preventDefault(); event.stopPropagation(); moved = false; }
        }, true);

        // Tabbing to a project slides it into view
        stage.addEventListener('focusin', (event) => {
            const print = event.target.closest('.print');
            if (live && print && event.target.matches(':focus-visible')) showPrint(print, false);
        });

        return {
            fit, step, draw, read, showPrint, goTo,
            isLive: () => live,
            first: () => items[glyphs.length].x - W / 2,
            near: () => live && scrollY < sceneTop + length + H
        };
    })();

    /* ------------------------------------------------------------------
       Skills: each row slides from its first word to its last
    ------------------------------------------------------------------ */
    const skills = (function () {
        const section = $('.skills'), rows = $$('.skill-row');
        let shares = [], at = null, visible = false;
        function fit() {
            section.classList.toggle('sliding', !still.matches);
            shares = rows.map((row) => still.matches ? 0 : Math.max(0, row.offsetWidth - section.clientWidth));
            if (still.matches) rows.forEach((row) => { row.style.transform = ''; });
        }
        new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; loop.wake(); }, { rootMargin: '20% 0px' }).observe(section);
        return {
            fit,
            step(dt) {
                if (!visible || still.matches) return false;
                const box = section.getBoundingClientRect();
                const goal = clamp((innerHeight * 0.92 - box.top) / (innerHeight * 0.92 + box.height * 0.35), 0, 1);
                at = at === null ? goal : at + (goal - at) * (1 - Math.exp(-dt * 8));
                rows.forEach((row, i) => {
                    row.style.transform = `translate3d(${(-(i % 2 ? 1 - at : at) * shares[i]).toFixed(1)}px,0,0)`;
                });
                return Math.abs(goal - at) > 0.0004;
            }
        };
    })();

    /* ------------------------------------------------------------------
       Soft sounds for the plug, made on the spot: there are no audio files.
       Nothing plays before the plug, its cable or the box is touched, and
       the audio goes back to sleep after a few quiet seconds.
    ------------------------------------------------------------------ */
    const sound = (function () {
        const Engine = window.AudioContext || window.webkitAudioContext;
        const button = $('.sound');
        // Two octaves of a pentatonic scale, so any notes sound good together
        const SCALE = [220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26, 739.99, 880];
        let audio = null, out = null, noise = null, on = true, timer = 0, next = 0, knocked = 0;
        try { on = localStorage.getItem('sound') !== 'off'; } catch (error) { /* storage blocked */ }

        function build() {
            audio = new Engine();
            // Rounds off the top, then adds one quiet echo that fades
            const soft = audio.createBiquadFilter(), echo = audio.createDelay(0.5), again = audio.createGain();
            out = audio.createGain();
            out.gain.value = 0.55;
            soft.frequency.value = 3800;
            soft.Q.value = 0.3;
            echo.delayTime.value = 0.21;
            again.gain.value = 0.2;
            out.connect(soft).connect(audio.destination);
            soft.connect(echo).connect(again).connect(echo);
            again.connect(audio.destination);
            noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.05), audio.sampleRate);
            const data = noise.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 4);
        }
        function sleep() {
            clearTimeout(timer);
            if (audio && audio.state === 'running') audio.suspend().catch(() => {});
        }
        // Awake and ready to play?
        function ready() {
            if (!on || !audio || document.hidden) return false;
            if (audio.state !== 'running') audio.resume().catch(() => {});
            clearTimeout(timer);
            timer = setTimeout(sleep, 4000);
            return true;
        }

        function tone(at, from, to, loud, time) {
            const voice = audio.createOscillator(), level = audio.createGain();
            voice.frequency.setValueAtTime(from, at);
            if (to !== from) voice.frequency.exponentialRampToValueAtTime(to, at + time * 0.7);
            level.gain.setValueAtTime(0, at);
            level.gain.linearRampToValueAtTime(loud, at + 0.004);
            level.gain.exponentialRampToValueAtTime(0.0001, at + time);
            voice.connect(level).connect(out);
            voice.start(at);
            voice.stop(at + time);
        }
        // Like a small wooden bar: a warm tone, a hint of its octave, and a short knock on top
        function note(key, loud, wait) {
            const at = audio.currentTime + 0.005 + wait, pitch = SCALE[key];
            const level = loud * Math.pow(440 / pitch, 0.3);
            tone(at, pitch, pitch, level * 0.34, 1.25);
            tone(at, pitch * 2, pitch * 2, level * 0.045, 0.5);
            tone(at, pitch * 4, pitch * 4, level * 0.07, 0.14);
        }
        function click(loud, pitch) {
            const at = audio.currentTime + 0.005, puff = audio.createBufferSource(), band = audio.createBiquadFilter(), level = audio.createGain();
            puff.buffer = noise;
            band.type = 'bandpass';
            band.frequency.value = pitch;
            band.Q.value = 0.9;
            level.gain.value = loud;
            puff.connect(band).connect(level).connect(out);
            puff.start(at);
        }

        function label() {
            button.setAttribute('aria-checked', String(on));
            button.lastElementChild.textContent = on ? 'on' : 'off';
        }
        label();
        button.addEventListener('click', () => {
            on = !on;
            try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch (error) { /* storage blocked */ }
            label();
            if (on) { sound.open(); sound.play(7, 0.7); } else sleep();
        });
        document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); });

        return {
            keys: SCALE.length,
            // Browsers allow sound only from a click, a tap or a key, so this runs inside those
            open() {
                if (!Engine) return;
                button.hidden = false;
                if (on && !audio) build();
                ready();
            },
            // Notes struck at the same moment follow each other closely, so a quick swipe becomes a run
            play(key, loud) {
                if (!ready()) return;
                const now = audio.currentTime;
                next = Math.max(now, next);
                if (next - now > 0.4) return;
                note(key, loud, next - now);
                next += 0.05;
            },
            // A click, a thud, and four rising notes while the current runs up the cable
            plugged() {
                if (!ready()) return;
                click(0.9, 1900);
                tone(audio.currentTime + 0.005, 210, 92, 0.5, 0.13);
                [2, 5, 7, 9].forEach((key, i) => note(key, 0.5 + i * 0.1, 0.1 + i * 0.18));
            },
            pulled() {
                if (!ready()) return;
                click(0.5, 1200);
                tone(audio.currentTime + 0.005, 180, 330, 0.3, 0.08);
                [5, 2].forEach((key, i) => note(key, 0.42 - i * 0.08, 0.05 + i * 0.13));
            },
            // The plug hits the floor or a wall
            knock(force) {
                const now = performance.now();
                if (now - knocked < 70 || !ready()) return;
                knocked = now;
                click(0.5 * force, 900);
                tone(audio.currentTime + 0.005, 250, 150, 0.3 * force, 0.07);
            }
        };
    })();

    /* ------------------------------------------------------------------
       The plug. Its cable runs out of the full stop in "Let’s connect.",
       or out of the Send button on phones. The cable is a chain of points
       and the plug a stiff body at its end. Carry it, throw it, or press
       it and it finds the box by itself. Once it is live, the cable can
       be played: every part of it has its own note, and the box sings.
    ------------------------------------------------------------------ */
    const plug = (function () {
        const contact = $('.contact'), bench = $('.bench'), button = $('.plug'), box = $('.box');
        const title = $('h2', contact), send = $('.send button'), note = $('.bench-note');
        const cable = $('.lead-base'), live = $('.lead-live'), spark = $('.lead-head');
        const eyes = $('.box-eyes'), sparks = $('.box-sparks'), mouth = $('.box-song');
        const LINKS = 18, GRAVITY = 2600;
        const point = () => ({ x: 0, y: 0, vx: 0, vy: 0, ox: 0, oy: 0 });
        const rope = Array.from({ length: LINKS + 1 }, point);
        const tail = rope[LINKS], nose = point(), body = [tail, nose], all = [...rope, nose];
        const base = rope[0], dock = { x: 0, y: 0 }, port = { x: 0, y: 0 };

        let mode = 'free'; // free, held, going or on
        let W = 0, floor = 0, unit = 1, size = 97, rest = 0, shape = '';
        let length = 0, reel = 0, angle = Math.PI / 2, spin = 0, power = 0;
        let hand = null, trip = null, thrown = 0, quiet = 0, visible = false, magnet = true;
        let stroke = null, touched = -1, ring = 0, ringAt = 0.5, phase = 0, song = 0, played = 0;

        // The heading in letters, numbered from the full stop, so the current can light them in turn
        const text = title.textContent;
        let n = text.length;
        title.setAttribute('aria-label', text);
        title.replaceChildren(...text.split(/( )/).map((word) => {
            const whole = document.createElement('span');
            whole.setAttribute('aria-hidden', 'true');
            if (word !== ' ') whole.className = 'whole';
            whole.append(...Array.from(word, (letter) => {
                n -= 1;
                if (letter === ' ') return letter;
                const node = document.createElement('i');
                node.textContent = letter;
                node.style.setProperty('--n', n);
                return node;
            }));
            return whole;
        }));
        const letters = $$('i', title).reverse(), dot = letters[0];

        function measure() {
            const area = bench.getBoundingClientRect(), stop = dot.getBoundingClientRect(), out = send.getBoundingClientRect();
            W = bench.clientWidth;
            floor = bench.clientHeight;
            unit = button.offsetWidth / 100;
            size = 97 * unit;
            port.x = box.offsetLeft + box.offsetWidth / 116;
            port.y = box.offsetTop + box.offsetWidth * 59 / 116;
            dock.x = port.x - 72 * unit;
            dock.y = port.y;
            if (stop.right < out.left) {
                const type = getComputedStyle(title), high = parseFloat(type.fontSize);
                const ink = document.createElement('canvas').getContext('2d');
                ink.font = '800 ' + high + "px 'Plus Jakarta Sans', system-ui, sans-serif";
                const full = ink.measureText('.');
                const line = (stop.height + full.fontBoundingBoxAscent - full.fontBoundingBoxDescent) / 2;
                base.x = stop.left - area.left + (full.actualBoundingBoxRight - full.actualBoundingBoxLeft) / 2;
                base.y = stop.top - area.top + line - full.actualBoundingBoxAscent / 2;
            } else {
                base.x = out.left - area.left + out.width / 2;
                base.y = out.bottom - area.top;
            }
            rest = Math.max(40, floor - 34 * unit - size - base.y);
        }

        /* ---- Physics: predict, satisfy the lengths, read the speed back ---- */
        function link(a, b, want, wa, wb) {
            const dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy) || 0.001;
            const push = (far - want) / far / (wa + wb);
            a.x += dx * push * wa; a.y += dy * push * wa;
            b.x -= dx * push * wb; b.y -= dy * push * wb;
        }
        function pose(x, y) {
            tail.x = x; tail.y = y;
            nose.x = x + Math.cos(angle) * size;
            nose.y = y + Math.sin(angle) * size;
        }
        const gap = () => Math.hypot(port.x - nose.x, port.y - nose.y);

        function advance(dt) {
            const free = mode === 'free';
            all.forEach((p) => {
                p.ox = p.x; p.oy = p.y;
                if (p === base || (!free && body.includes(p))) return;
                const drag = Math.exp(-dt * (body.includes(p) ? 1.5 : 2.4));
                p.vx *= drag;
                p.vy = p.vy * drag + GRAVITY * dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
            });

            if (mode === 'held') carry(dt);
            else if (mode === 'going') travel(dt);
            else if (mode === 'on') seat();

            // The cable pays out while it is pulled and winds itself back when let go
            const across = tail.x - base.x, far = Math.hypot(across, tail.y - base.y);
            if (free && thrown > 0) {
                length = Math.max(length, far * 1.04);
                reel = 0;
            } else if (free) {
                const firm = length < rest ? 130 : 46;
                reel = Math.max(-1050, reel + ((rest - length) * firm - reel * 1.3 * Math.sqrt(firm)) * dt);
                length = Math.max(20, length + reel * dt);
                if (length < rest) length = Math.min(length, Math.max(20, far * 1.03 + 8)); // stays taut while it falls
            } else {
                const need = Math.max(rest, far + Math.abs(across) * 0.5 + 12);
                length = Math.max(far, length + (need - length) * (1 - Math.exp(-dt * 20)));
                reel = 0;
            }

            const part = length / LINKS, heavy = free ? 0.14 : 0;
            for (let round = 0; round < 12; round++) {
                for (let i = LINKS; i > 0; i--) link(rope[i - 1], rope[i], part, i === 1 ? 0 : 1, i === LINKS ? heavy : 1);
                for (let i = 1; i < LINKS; i++) {
                    const p = rope[i], next = rope[i + 1], before = rope[i - 1];
                    // Not farther from the hole than its share of cable, and no sharp folds
                    if (Math.hypot(p.x - base.x, p.y - base.y) > part * i) link(base, p, part * i, 0, 1);
                    if (Math.hypot(next.x - before.x, next.y - before.y) < part * 1.45) link(before, next, part * 1.45, i === 1 ? 0 : 1, i === LINKS - 1 ? heavy : 1);
                }
                if (free) {
                    const far = Math.hypot(tail.x - base.x, tail.y - base.y);
                    if (far > length) link(base, tail, length, 0, 1); // the cable itself never stretches
                    link(tail, nose, size, 1, 1);
                    // A stiff sleeve: the cable can bend at the plug, but not fold
                    [0.97, 0.94].forEach((firm, i) => {
                        const p = rope[LINKS - 1 - i], open = (part * (i + 1) + size) * firm;
                        if (Math.hypot(nose.x - p.x, nose.y - p.y) < open) link(p, nose, open, 1, heavy);
                    });
                } else {
                    // In the hand or the box the cable leaves the plug in line with it
                    [0.4, 0.14].forEach((firm, i) => {
                        const p = rope[LINKS - 1 - i], back = part * (i + 1);
                        p.x += (tail.x - Math.cos(angle) * back - p.x) * firm;
                        p.y += (tail.y - Math.sin(angle) * back - p.y) * firm;
                    });
                }
                for (let i = 1; i < LINKS; i++) if (rope[i].y > floor - 2) rope[i].y = floor - 2;
            }
            if (free) link(tail, nose, size, 0, 1);

            let fastest = 0;
            all.forEach((p) => {
                if (p === base) return;
                p.vx = (p.x - p.ox) / dt;
                p.vy = (p.y - p.oy) / dt;
                if (free && body.includes(p)) hit(p);
                else if (p.y >= floor - 2.01) p.vx *= 0.8;
                fastest = Math.max(fastest, Math.abs(p.vx), Math.abs(p.vy));
            });
            if (free) {
                const before = angle;
                angle = Math.atan2(nose.y - tail.y, nose.x - tail.x);
                spin = clamp(Math.atan2(Math.sin(angle - before), Math.cos(angle - before)) / dt, -30, 30);
                if (thrown > 0) fly(dt);
                else if (fastest < 14) all.forEach((p) => { p.x += (base.x - p.x) * Math.min(1, dt * 1.8); });
            }

            const goal = mode === 'on' ? 1 : 0;
            if (power !== goal) {
                power = goal ? Math.min(1, power + dt / 0.65) : Math.max(0, power - dt / 0.2);
                if (power === 1) contact.classList.add('powered');
                fastest = 99;
            }
            quiet = fastest < 1.5 && Math.abs(spin) < 0.03 && (!free || Math.abs(rest - length) < 0.4) && mode !== 'going' ? quiet + dt : 0;
        }

        // A thrown plug flies on a loose cable. If it is heading for the box, the box helps it in.
        function fly(dt) {
            const dx = port.x - nose.x, dy = port.y - nose.y, far = Math.hypot(dx, dy);
            const fast = Math.hypot(tail.vx, tail.vy);
            thrown = tail.y > floor - 30 * unit && fast < 200 ? 0 : thrown - dt;
            if (far < 60 * unit) { go(0.1); return; }
            if (dx > 0 && far < 420 * unit && (tail.vx * dx + tail.vy * dy) > fast * far * 0.7) {
                const turn = 1 - Math.exp(-dt * 9);
                body.forEach((p) => {
                    p.vx += (dx / far * fast - p.vx) * turn;
                    p.vy += (dy / far * fast - GRAVITY * dt - p.vy) * turn;
                });
            }
        }
        // Floor and side walls for the loose plug
        function hit(p) {
            const low = floor - 21 * unit * Math.abs(Math.cos(angle)) - 1;
            const wall = p.x < 8 || p.x > W - 8, blow = Math.max(p.y > low ? p.vy : 0, wall ? Math.abs(p.vx) : 0);
            if (p.y > low) { p.y = low; p.vy = p.vy > 60 ? -0.36 * p.vy : 0; p.vx *= 0.82; }
            if (wall) { p.x = clamp(p.x, 8, W - 8); p.vx *= -0.45; }
            if (blow > 260) sound.knock(Math.min(1, blow / 1500));
            const fast = Math.hypot(p.vx, p.vy);
            if (fast > 2600) { p.vx *= 2600 / fast; p.vy *= 2600 / fast; }
        }

        /* ---- In the hand: hangs from the grip, then levels out and aims as the box gets close ---- */
        function carry(dt) {
            const near = clamp((340 * unit - gap()) / (250 * unit), 0, 1);
            const goal = 1.05 * (1 - near * near * (3 - 2 * near)) + clamp(-hand.vx * 0.0003, -0.4, 0.4);
            spin += ((goal - angle) * 200 - spin * 17) * dt;
            angle += spin * dt;
            hand.vx *= Math.exp(-dt * 6);
            const cos = Math.cos(angle), sin = Math.sin(angle);
            let x = hand.x - hand.along * cos + hand.side * sin;
            let y = Math.min(hand.y - hand.along * sin - hand.side * cos, floor - 24 * unit);
            y = Math.min(y, floor - 24 * unit - sin * size);
            // The box pulls like a magnet, and takes over for the last bit
            const far = Math.hypot(port.x - x - cos * size, port.y - y - sin * size);
            if (far > 92 * unit) magnet = true;
            const pull = magnet ? clamp((74 * unit - far) / (52 * unit), 0, 1) : 0;
            x += (port.x - 100 * unit - x) * pull * pull;
            y += (port.y - y) * pull;
            pose(x, y);
            if (magnet && far < 30 * unit) go(0.07);
        }

        /* ---- On its own way to the box: a short arc, then straight in ---- */
        function go(time) {
            trip = { x: tail.x, y: tail.y, angle: Math.atan2(Math.sin(angle), Math.cos(angle)), at: 0, time };
            mode = 'going';
            thrown = spin = quiet = 0;
        }
        function travel(dt) {
            trip.at += dt;
            const share = Math.min(1, trip.at / trip.time), ease = share * share * (3 - 2 * share);
            const push = clamp((trip.at - trip.time) / 0.09, 0, 1);
            angle = trip.angle * (1 - ease);
            pose(
                trip.x + (dock.x - 28 * unit - trip.x) * ease + 28 * unit * push * push,
                trip.y + (dock.y - trip.y) * ease - Math.sin(share * Math.PI) * Math.min(90, trip.time * 110)
            );
            if (push === 1) connect();
        }
        // Seated in the box. Pulling stretches it a little, then it comes loose.
        function seat() {
            angle = spin = 0;
            let out = 0;
            if (hand) {
                const pull = Math.hypot(hand.x - hand.fromX, hand.y - hand.fromY);
                if (pull > 48 * unit) { unplug(); return; }
                out = Math.min(8, pull * 0.17) * unit;
            }
            pose(dock.x - out, dock.y);
        }

        function connect() {
            mode = 'on';
            quiet = 0;
            if (hand) { hand.fromX = hand.x; hand.fromY = hand.y; }
            state(true);
            burst(1);
            sing(620, 1);
            sound.plugged();
            if (navigator.vibrate) navigator.vibrate(14);
        }
        function unplug() {
            state(false);
            burst(0.6);
            sound.pulled();
            ring = thrown = played = 0;
            magnet = false; // until it has moved away
            if (hand) mode = 'held';
            else loose(-420, -240);
        }
        function state(on) {
            bench.classList.toggle('on', on);
            if (!on) contact.classList.remove('powered');
            button.setAttribute('aria-pressed', String(on));
            note.textContent = on ? 'Now play the cable' : 'Plug me in';
        }
        function burst(force) {
            if (still.matches) return;
            box.firstElementChild.animate([
                { transform: 'none' },
                { transform: `translateX(${5 * force}px) scale(${1 - 0.05 * force}, ${1 + 0.05 * force})`, offset: 0.2 },
                { transform: `translateX(${-2 * force}px) scale(${1 + 0.03 * force}, ${1 - 0.04 * force})`, offset: 0.5 },
                { transform: 'none' }
            ], { duration: 460, easing: 'ease-out' });
            sparks.animate([
                { opacity: 0, transform: 'scale(0.5)' },
                { opacity: 1, transform: 'scale(1)', offset: 0.3 },
                { opacity: 0, transform: `scale(${1 + 0.35 * force})` }
            ], { duration: 420, easing: 'ease-out' });
        }

        /* ---- The cable as an instrument ---- */
        // The place on the cable that is next to a point, from 0 at the hole to 1 at the plug, or -1
        function touching(x, y, reach) {
            let best = -1;
            for (let i = 0; i < LINKS; i++) {
                const a = rope[i], dx = rope[i + 1].x - a.x, dy = rope[i + 1].y - a.y;
                const share = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
                const far = Math.hypot(a.x + dx * share - x, a.y + dy * share - y);
                if (far < reach) { reach = far; best = (i + share) / LINKS; }
            }
            return best;
        }
        // Follows a finger or the mouse, and strikes the cable wherever it meets a new part of it
        function follow(event) {
            if (hand || !visible || (mode !== 'on' && mode !== 'free')) return;
            const now = spot(event), from = stroke || now, reach = event.pointerType === 'mouse' ? 9 : 20;
            const dx = now.x - from.x, dy = now.y - from.y, far = Math.hypot(dx, dy), steps = Math.max(1, Math.ceil(far / reach));
            const fast = stroke ? far / Math.max(4, event.timeStamp - stroke.time) : 0.6; // px per ms
            for (let i = 1; i <= steps; i++) {
                const at = touching(from.x + dx * i / steps, from.y + dy * i / steps, touched < 0 ? reach : reach * 1.6);
                const key = at < 0 ? -1 : Math.min(sound.keys - 1, Math.floor(at * sound.keys));
                if (key >= 0 && key !== touched) strike(key, at, dx, dy, clamp(0.35 + fast * 0.4, 0.4, 1));
                touched = key;
            }
            stroke = now;
            stroke.time = event.timeStamp;
        }
        function strike(key, at, dx, dy, force) {
            if (mode === 'free') {
                // Without power it only swings
                if (still.matches) return;
                const far = Math.hypot(dx, dy) || 1;
                for (let i = 1; i < LINKS; i++) {
                    const share = Math.exp(-Math.pow((i / LINKS - at) * 4, 2)) * 260 * force;
                    rope[i].vx += dx / far * share;
                    rope[i].vy += dy / far * share;
                }
                wakeUp();
                return;
            }
            sound.play(key, force);
            sing(230, 1.25 - key * 0.05);
            if (++played === 12) note.textContent = 'Nice tune';
            if (still.matches) return;
            const a = rope[Math.floor(at * LINKS)] || base, b = rope[Math.min(LINKS, Math.floor(at * LINKS) + 1)];
            ring = 13 * force * (dy * (b.x - a.x) - dx * (b.y - a.y) < 0 ? -1 : 1);
            ringAt = clamp(at, 0.06, 0.94);
            phase = 0;
            hop(letters[Math.round(key / (sound.keys - 1) * (letters.length - 1))]);
            wakeUp();
        }
        // The box opens its mouth for a moment, wide for low notes
        function sing(time, wide) {
            mouth.style.transform = `scale(${wide})`;
            bench.classList.add('singing');
            clearTimeout(song);
            song = setTimeout(() => bench.classList.remove('singing'), time);
        }
        function hop(letter) {
            letter.animate([
                { transform: 'none' },
                { transform: 'translateY(-0.09em) rotate(-3deg)', offset: 0.3 },
                { transform: 'none' }
            ], { duration: 420, easing: 'ease-out' });
        }

        // Lets the plug go with a speed
        function loose(vx, vy) {
            mode = 'free';
            quiet = 0;
            body.forEach((p) => { p.vx = vx; p.vy = vy; });
            nose.vx -= Math.sin(angle) * size * spin;
            nose.vy += Math.cos(angle) * size * spin;
        }
        // Remembers where on the plug the finger is
        function grip(x, y) {
            const cos = Math.cos(angle), sin = Math.sin(angle), dx = x - tail.x, dy = y - tail.y;
            hand.along = clamp(dx * cos + dy * sin, 0, size);
            hand.side = clamp(dy * cos - dx * sin, -30, 30);
        }
        function toggle() {
            if (mode === 'on') unplug();
            else if (still.matches) { angle = 0; pose(dock.x, dock.y); connect(); }
            else if (mode !== 'going') go(clamp(Math.hypot(dock.x - tail.x, dock.y - tail.y) / 900, 0.35, 0.75));
            wakeUp();
        }

        const spot = (event) => {
            const area = bench.getBoundingClientRect();
            return { x: event.clientX - area.left, y: event.clientY - area.top };
        };
        let carried = false;
        button.addEventListener('pointerdown', (event) => {
            if (hand || event.button) return;
            const { x, y } = spot(event);
            hand = { id: event.pointerId, x, y, fromX: x, fromY: y, vx: 0, vy: 0, time: event.timeStamp, along: 0, side: 0 };
            carried = false;
            button.setPointerCapture(event.pointerId);
            grip(x, y);
            if (mode !== 'on') { mode = 'held'; magnet = true; }
            sound.open();
            wakeUp();
        });
        button.addEventListener('pointermove', (event) => {
            if (!hand || event.pointerId !== hand.id) return;
            const { x, y } = spot(event), time = Math.max(1, event.timeStamp - hand.time) / 1000;
            hand.vx += ((x - hand.x) / time - hand.vx) * 0.5;
            hand.vy += ((y - hand.y) / time - hand.vy) * 0.5;
            hand.x = x; hand.y = y; hand.time = event.timeStamp;
            if (Math.hypot(x - hand.fromX, y - hand.fromY) > 5) { carried = true; root.classList.add('carrying'); }
            wakeUp();
        });
        function release(event) {
            if (!hand || event.pointerId !== hand.id) return;
            const fresh = event.timeStamp - hand.time < 90 && event.type === 'pointerup';
            const { vx, vy } = hand;
            hand = stroke = null;
            if (event.type === 'pointerup') sound.open();
            root.classList.remove('carrying');
            if (mode === 'held') {
                loose(fresh ? vx : 0, fresh ? vy : 0);
                thrown = fresh && Math.hypot(vx, vy) > 420 ? 0.7 : 0;
            }
            wakeUp();
        }
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => button.addEventListener(name, release));
        // A press without a drag, or Enter and Space, sends the plug on its way
        button.addEventListener('click', (event) => {
            sound.open();
            if (carried && event.detail) carried = false;
            else toggle();
        });
        box.addEventListener('click', () => { sound.open(); toggle(); });

        contact.addEventListener('pointermove', follow);
        contact.addEventListener('pointerdown', (event) => {
            if (event.button || event.target.closest('a, button, input, textarea, .box')) return;
            stroke = null;
            touched = -1;
            if (mode === 'on') sound.open();
            follow(event);
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => contact.addEventListener(name, (event) => {
            if (name === 'pointerup' && mode === 'on' && touched >= 0) sound.open();
            if (name === 'pointerup' && event.pointerType === 'mouse') return;
            stroke = null;
            touched = -1;
        }));

        new IntersectionObserver((entries) => {
            const now = entries[entries.length - 1];
            visible = now.isIntersecting;
            if (now.intersectionRatio > 0.55 && !bench.classList.contains('in')) {
                bench.classList.add('in');
                if (mode === 'free' && !still.matches) {
                    // Falls out of its hole the first time it is seen
                    rope.forEach((p, i) => { p.x = base.x; p.y = base.y + i; p.vx = p.vy = 0; });
                    angle = Math.PI / 2;
                    pose(base.x, base.y + LINKS);
                    length = 20;
                    body.forEach((p) => { p.vx = 210; p.vy = 0; });
                }
            }
            wakeUp();
        }, { threshold: [0, 0.6] }).observe(bench);

        function wakeUp() {
            quiet = 0;
            if (still.matches) settle();
            else loop.wake();
        }
        // The resting position, worked out in one go
        function settle() {
            for (let i = 0; i < 700 && quiet < 0.2; i++) advance(1 / 100);
            draw();
        }

        // A struck cable trembles around the place where it was struck
        const drawn = Array.from({ length: LINKS + 1 }, point);
        function tremble() {
            const push = ring * Math.sin(phase);
            rope.forEach((p, i) => {
                const q = drawn[i];
                q.x = p.x; q.y = p.y;
                if (!push || i === 0 || i === LINKS) return;
                const dx = rope[i + 1].x - rope[i - 1].x, dy = rope[i + 1].y - rope[i - 1].y, far = Math.hypot(dx, dy) || 1;
                const share = push * Math.exp(-Math.pow((i / LINKS - ringAt) * length / 150, 2)) * Math.min(1, i / 2, (LINKS - i) / 3);
                q.x -= dy / far * share;
                q.y = Math.min(floor - 2, p.y + dx / far * share);
            });
            return drawn;
        }

        function draw() {
            const rope = tremble();
            let line = `M${base.x.toFixed(1)} ${base.y.toFixed(1)}`;
            for (let i = 1; i < LINKS; i++) {
                const a = rope[i], b = rope[i + 1], half = i === LINKS - 1 ? 1 : 0.5;
                line += `Q${a.x.toFixed(1)} ${a.y.toFixed(1)} ${(a.x + (b.x - a.x) * half).toFixed(1)} ${(a.y + (b.y - a.y) * half).toFixed(1)}`;
            }
            cable.setAttribute('d', line);
            live.style.visibility = power > 0 ? 'visible' : '';
            spark.style.visibility = power > 0 && power < 1 && mode === 'on' ? 'visible' : '';
            if (power > 0) {
                live.setAttribute('d', line);
                live.style.strokeDasharray = power < 1 ? `0 ${1 - power} ${power} 0` : 'none';
                const at = (1 - power) * LINKS, i = Math.min(LINKS - 1, Math.floor(at)), a = rope[i], b = rope[i + 1];
                spark.setAttribute('cx', (a.x + (b.x - a.x) * (at - i)).toFixed(1));
                spark.setAttribute('cy', (a.y + (b.y - a.y) * (at - i)).toFixed(1));
            }
            button.style.transform = `translate3d(${tail.x.toFixed(2)}px,${(tail.y - 25 * unit).toFixed(2)}px,0) rotate(${angle.toFixed(4)}rad)`;

            const awake = mode === 'held' || mode === 'going' || thrown > 0;
            bench.classList.toggle('awake', awake);
            bench.classList.toggle('close-by', awake && gap() < 190 * unit);
            if (awake) {
                const x = clamp((tail.x + nose.x) / 2 - port.x - 60, -400, 200) / 90, y = clamp((tail.y + nose.y) / 2 - port.y, -400, 200) / 90;
                eyes.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
            }
        }

        function fit() {
            measure();
            const now = [W, floor, base.x, base.y, unit].map(Math.round).join();
            if (!W || now === shape) return;
            shape = now;
            hand = null;
            thrown = reel = 0;
            if (mode === 'on') { angle = spin = 0; pose(dock.x, dock.y); }
            else { mode = 'free'; angle = Math.PI / 2; pose(base.x, base.y + rest); }
            length = rest;
            all.forEach((p, i) => {
                if (i > 0 && i < LINKS) { p.x = base.x + (tail.x - base.x) * i / LINKS; p.y = base.y + (tail.y - base.y) * i / LINKS; }
                p.vx = p.vy = 0;
            });
            if (mode === 'on') wakeUp();
            else draw();
        }
        new ResizeObserver(fit).observe(contact);

        return {
            fit,
            step(dt) {
                if (!visible || still.matches || (quiet > 0.3 && !ring)) return false;
                const parts = Math.ceil(dt / 0.0085);
                for (let i = 0; i < parts; i++) advance(dt / parts);
                phase += dt * 62;
                ring *= Math.exp(-dt * 5);
                if (Math.abs(ring) < 0.15) ring = 0;
                draw();
                return quiet <= 0.3 || ring !== 0;
            },
            nudge() {
                if (mode !== 'free' || still.matches) return;
                body.forEach((p) => { p.vx += 330; p.vy -= 190; });
                wakeUp();
            },
            plugIn() {
                if (mode === 'on') { power = 0; contact.classList.remove('powered'); burst(1); wakeUp(); }
                else if (mode === 'free') toggle();
            }
        };
    })();

    const loop = (function () {
        let frame = 0, before = 0;
        function tick(now) {
            frame = 0;
            let left = Math.min(0.05, (now - before) / 1000 || 0.016), busy = false;
            before = now;
            if (wire.near()) {
                // Fixed small steps keep the springs stable on slow screens
                const parts = Math.ceil(left / 0.009);
                for (let i = 0; i < parts; i++) busy = wire.step(left / parts);
                wire.draw();
            }
            if (skills.step(left)) busy = true;
            if (plug.step(left)) busy = true;
            if (busy) frame = requestAnimationFrame(tick);
        }
        return {
            wake() {
                if (frame) return;
                before = performance.now() - 16;
                frame = requestAnimationFrame(tick);
            }
        };
    })();

    addEventListener('scroll', () => { wire.read(); loop.wake(); }, { passive: true });
    function fitAll(again) { wire.fit(again); skills.fit(); plug.fit(); loop.wake(); }
    addEventListener('resize', () => fitAll(false));
    still.addEventListener('change', () => fitAll(false));
    // The letters are measured, so wait for the typeface, but never for long
    Promise.race([
        document.fonts.load("800 100px 'Plus Jakarta Sans'", 'Arpit Yadav'),
        new Promise((resolve) => setTimeout(resolve, 1500))
    ]).catch(() => {}).then(() => {
        fitAll(false);
        document.fonts.ready.then(() => fitAll(true));
        jump(location.hash, false);
    });

    /* Sections slide in once */
    const once = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('in');
            once.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.slide').forEach((node) => once.observe(node));

    /* ------------------------------------------------------------------
       Links inside the page and project details
    ------------------------------------------------------------------ */
    const cases = new Map($$('.case').map((dialog) => [dialog.id, dialog]));
    let open = null, opener = null, pushed = false;

    function jump(hash, smooth) {
        const id = hash.slice(1);
        if (cases.has(id)) { show(id); return true; }
        if (!wire.isLive()) return false;
        if (id === 'work') { wire.goTo(wire.first(), smooth); return true; }
        if (id === 'top') { wire.goTo(0, smooth); return true; }
        const node = id && document.getElementById(id);
        if (!node) return false;
        scrollTo({ top: node.getBoundingClientRect().top + scrollY - (id === 'contact' ? 120 : 0), behavior: smooth ? 'smooth' : 'auto' });
        return true;
    }

    const printOf = (id) => $(`.print[data-project="${id}"]`);

    function swap(id) {
        const next = id ? cases.get(id) : null, old = open;
        open = next;
        if (old) {
            const frame = $('iframe', old); // stops the video
            if (frame) { frame.parentElement.classList.remove('playing'); frame.remove(); }
            old.close();
            old.classList.remove('following');
        }
        root.classList.toggle('locked', Boolean(next));
        if (next) { next.showModal(); next.scrollTop = 0; $('h2', next).focus({ preventScroll: true }); }
        else if (opener) { opener.focus({ preventScroll: true }); opener = null; }
    }

    // The photo itself grows into the page and shrinks back
    function morph(from, to, change) {
        const visible = (node) => { const box = node.getBoundingClientRect(); return box.right > 0 && box.left < innerWidth && box.bottom > 0 && box.top < innerHeight; };
        if (!document.startViewTransition || still.matches || !from || !visible(from)) { change(); return; }
        from.style.viewTransitionName = 'shot';
        root.classList.add('morphing');
        const transition = document.startViewTransition(() => {
            from.style.viewTransitionName = '';
            change();
            if (to) to.style.viewTransitionName = 'shot';
        });
        transition.ready.catch(() => {});
        transition.finished.finally(() => {
            if (to) to.style.viewTransitionName = '';
            root.classList.remove('morphing');
        });
    }

    function show(id) {
        if (open && open.id === id) return;
        const print = printOf(id);
        if (open) { cases.get(id).classList.add('following'); swap(id); if (wire.isLive()) wire.showPrint(print, false); return; }
        morph($('.photo', print), $('.case-media', cases.get(id)), () => swap(id));
    }
    function hide() {
        if (!open) return;
        const id = open.id, print = printOf(id);
        morph($('.case-media', open), $('.photo', print), () => swap(null));
    }
    function leave() {
        if (pushed) { history.back(); return; }
        history.replaceState(null, '', location.pathname + location.search);
        hide();
    }

    document.addEventListener('click', (event) => {
        const link = event.target.closest('a[href^="#"]');
        if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const hash = link.getAttribute('href');
        if (cases.has(hash.slice(1))) {
            event.preventDefault();
            if (open) history.replaceState(null, '', hash);
            else { opener = link.tabIndex < 0 ? $('h3 a', link.closest('.print')) : link; pushed = true; history.pushState(null, '', hash); }
            show(hash.slice(1));
        } else if (jump(hash, true)) {
            event.preventDefault();
            if (link.classList.contains('skip')) { const node = $(hash); node.tabIndex = -1; node.focus({ preventScroll: true }); }
        }
    });
    cases.forEach((dialog) => {
        $('.case-close', dialog).addEventListener('click', leave);
        dialog.addEventListener('cancel', (event) => { event.preventDefault(); leave(); });
        dialog.addEventListener('close', () => { if (dialog === open) leave(); });
        const play = $('.case-play', dialog);
        if (play) play.addEventListener('click', () => {
            const frame = document.createElement('iframe');
            frame.title = $('h2', dialog).textContent + ' video';
            frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
            frame.src = 'https://www.youtube-nocookie.com/embed/' + play.dataset.video + '?autoplay=1&rel=0';
            play.parentElement.classList.add('playing');
            play.parentElement.append(frame);
            frame.focus();
        });
    });
    addEventListener('popstate', () => {
        const id = location.hash.slice(1);
        if (cases.has(id)) show(id);
        else { pushed = false; hide(); }
    });

    /* Theme */
    (function () {
        const button = $('.theme-toggle');
        function label() {
            const dark = root.dataset.theme === 'dark';
            button.setAttribute('aria-checked', String(dark));
            $('meta[name="theme-color"]').content = dark ? '#0A0A0B' : '#F6F5F2';
        }
        label();
        button.addEventListener('click', () => {
            root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem('theme', root.dataset.theme); } catch (error) { /* storage blocked */ }
            label();
        });
    })();

    /* Contact form: each finished field nudges the plug, a sent message plugs it in */
    (function () {
        const form = $('.contact-form'), status = $('.form-status');
        const submit = $('button[type="submit"]', form);
        const fields = $$('label > *', form);
        const opened = Date.now();
        let done = 0;
        form.addEventListener('input', () => {
            const now = fields.filter((field) => field.value && field.checkValidity()).length;
            if (now > done) plug.nudge();
            done = now;
        });
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (submit.disabled) return;
            // A filled trap field or an instant submit means a bot
            if (form.elements._gotcha.value || Date.now() - opened < 3000) {
                status.textContent = 'That was quick. Please wait a moment and try again.';
                return;
            }
            submit.disabled = true;
            status.textContent = 'Sending…';
            try {
                const response = await fetch(form.action, {
                    method: 'POST',
                    body: new FormData(form),
                    headers: { Accept: 'application/json' },
                    credentials: 'omit'
                });
                if (!response.ok) throw new Error(String(response.status));
                form.reset();
                done = 0;
                plug.plugIn();
                status.textContent = 'Sent. I’ll reply by email.';
            } catch (error) {
                status.textContent = 'The message didn’t send. Please try again, or message me on LinkedIn.';
            } finally {
                submit.disabled = false;
            }
        });
    })();
})();
