/* arpity.me: no libraries. One loop moves everything, and it sleeps when nothing moves. */
(function () {
    'use strict';

    const root = document.documentElement;
    const $ = (selector, scope) => (scope || document).querySelector(selector);
    const $$ = (selector, scope) => Array.from((scope || document).querySelectorAll(selector));
    const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const SVG = 'http://www.w3.org/2000/svg';
    function shape(name, attributes, parent) {
        const node = document.createElementNS(SVG, name);
        Object.keys(attributes || {}).forEach((key) => node.setAttribute(key, attributes[key]));
        if (parent) parent.append(node);
        return node;
    }

    // Everything that travels has a soft start and a long, calm stop
    const glide = (share) => 1 - Math.pow(1 - Math.pow(share, 1.7), 3.6);

    root.classList.add('js');

    /* ------------------------------------------------------------------
       The scroll. A mouse wheel glides, links travel. Touch, touchpads
       and keys stay the browser's own. Everything on the page follows
       page.at, the same position a moment later.
    ------------------------------------------------------------------ */
    const page = (function () {
        let at = scrollY, goal = null, trip = null, mine = 0, firm = 7.5, box = null, armed = null, late = 0;
        const top = () => box ? box.scrollTop : scrollY;
        const most = () => box ? box.scrollHeight - box.clientHeight : root.scrollHeight - innerHeight;
        function place(y) {
            mine = y;
            if (box) box.scrollTop = y;
            else scrollTo(0, y);
        }
        function stop() { goal = trip = null; }
        function toward(y, rate) {
            if (goal === null) mine = top();
            trip = null;
            goal = clamp(y, 0, most());
            firm = rate;
            loop.wake();
        }

        // A wheel turns in whole notches, a touchpad sends a stream of small steps
        function wheel(event) {
            const notch = !event.deltaX && !event.shiftKey && (event.deltaMode === 1 || (event.wheelDeltaY && event.wheelDeltaY % 120 === 0));
            if (event.ctrlKey || still.matches) return;
            if (!notch || late > 14) { stop(); arm(false); return; }
            const field = event.target.closest('textarea');
            if (!armed || (field && field.scrollHeight > field.clientHeight)) { arm(true); return; }
            event.preventDefault();
            const step = event.deltaMode === 1 ? event.deltaY * 36 : event.deltaY;
            toward((goal === null ? top() : goal) + step, 7.5);
        }
        // Only a listener that has to stop the native scroll is allowed to hold it up,
        // and a computer that can't keep up with the glide gets its own scrolling back
        function arm(now) {
            if (now === armed) return;
            armed = now;
            removeEventListener('wheel', wheel);
            addEventListener('wheel', wheel, { passive: !now });
        }
        arm(matchMedia('(pointer: fine)').matches);

        addEventListener('scroll', () => {
            if (!box && (goal !== null || trip) && Math.abs(scrollY - mine) > 3) stop(); // the scrollbar or a key took over
            loop.wake();
        }, { passive: true });
        addEventListener('touchstart', stop, { passive: true });
        addEventListener('keydown', (event) => { if (/^(Arrow(Up|Down)|Page|Home|End| )/.test(event.key)) stop(); });

        return {
            get at() { return at; },
            step(dt) {
                const guided = goal !== null || trip;
                if (guided) late = Math.max(0, late + (dt > 0.03 ? 1 : -0.25));
                if (trip) {
                    trip.done = Math.min(1, trip.done + dt / trip.time);
                    place(trip.from + (trip.to - trip.from) * glide(trip.done));
                    if (trip.done === 1) trip = null;
                } else if (goal !== null) {
                    mine += (goal - mine) * (1 - Math.exp(-dt * firm));
                    if (Math.abs(goal - mine) < 0.4) { mine = goal; goal = null; }
                    place(mine);
                }
                const now = scrollY;
                at += (now - at) * (1 - Math.exp(-dt * (guided ? 15 : 8.5)));
                if (Math.abs(now - at) < 0.12) at = now;
                return goal !== null || trip || at !== now;
            },
            to(y, smooth) {
                stop();
                if (!smooth || still.matches) {
                    // At once, and always the page itself, also behind an open project
                    scrollTo(0, y);
                    at = scrollY;
                } else {
                    const from = top(), to = clamp(y, 0, most());
                    trip = { from, to, time: clamp(0.7 + Math.abs(to - from) / 3600, 0.8, 1.9), done: 0 };
                }
                loop.wake();
            },
            hold(y) { stop(); place(clamp(y, 0, most())); },
            // Lets go with a speed, in pixels per second
            fling(speed) { if (Math.abs(speed) > 60) toward(top() + clamp(speed * 0.3, -900, 900), 4.2); },
            inside(dialog) { stop(); box = dialog; }
        };
    })();

    /* ------------------------------------------------------------------
       What a photo hangs from: two threads, a ring on the wire, and the
       cable that goes on into the picture. In the photos it enters at the
       top centre and is 1.8% of their height thick.
    ------------------------------------------------------------------ */
    function hanger(hang) {
        const node = shape('svg', { 'aria-hidden': 'true' }), threads = shape('path', {}, node), image = $('img', hang), photo = $('.photo', hang);
        const feeds = image ? ['feed', 'feed feed-live'].map((name) => shape('path', { class: name, pathLength: '1' }, node)) : [];
        const ring = shape('circle', { r: '5' }, node), ratio = image ? image.getAttribute('height') / image.getAttribute('width') : 0;
        // The frame, how far it hangs below the ring, the width of the whole picture, and how far that has drifted
        let wide = 0, tall = 0, drop = 0, plane = 0, shift = 0, flying = false;

        function tie(left, low) {
            const inset = Math.min((wide - left * 2) * 0.08, 28), y = low.toFixed(1);
            threads.setAttribute('d', `M${(left + inset).toFixed(1)} ${y}L${wide / 2} 0L${(wide - left - inset).toFixed(1)} ${y}`);
        }
        function cable(end, low) {
            const from = (wide / 2).toFixed(1), to = end.toFixed(1), middle = (low * 0.5).toFixed(1);
            feeds.forEach((feed) => feed.setAttribute('d', `M${from} 0C${from} ${middle} ${to} ${middle} ${to} ${(low + 2).toFixed(1)}`));
        }
        const pose = () => ({ wide, tall, drop, plane, left: (wide - plane) / 2 + shift, top: (tall - plane * ratio) * 0.72 });

        return {
            node, image, pose,
            fit(height) {
                wide = hang.offsetWidth;
                drop = height;
                node.style.height = drop + 'px';
                ring.setAttribute('cx', wide / 2);
                hang.style.transformOrigin = `50% ${-drop}px`;
                tie(0, drop);
                if (!image) return;
                // As the styles have it: 12% wider than the frame, or as high as the frame if that is more
                tall = photo.offsetHeight;
                plane = Math.max(wide * 1.12, tall / ratio);
                feeds.forEach((feed) => { feed.style.strokeWidth = (plane * ratio * 0.018).toFixed(2); });
            },
            // The picture drifts inside its frame, and the cable above bends along
            drift(share) {
                shift = share * wide * 1.12;
                image.style.transform = `translate3d(${(share * 100).toFixed(2)}%,0,0)`;
                cable(wide / 2 + shift, drop);
            },
            // On the way from another hook. Both show a part of the same picture, so the picture stays whole
            // and only the frame around it changes. Nothing is drawn anew for it: the frame is stretched to
            // its shape, and the picture inside is stretched back by the same amount
            blend(from, share) {
                const own = pose(), mix = (key) => from[key] + (own[key] - from[key]) * share, scale = mix('plane') / plane;
                const left = (wide - mix('wide') / scale) / 2, low = mix('drop') / scale, x = mix('left') / scale, y = mix('top') / scale;
                const across = mix('wide') / scale / wide, down = mix('tall') / scale / tall;
                const set = (node, dx, dy, sx, sy) => { node.style.transform = `translate(${dx.toFixed(2)}px,${dy.toFixed(2)}px) scale(${sx.toFixed(5)},${sy.toFixed(5)})`; };
                if (!flying) {
                    flying = true;
                    // All of the picture, also what the frame hides
                    Object.assign(image.style, { left: '0', top: '0', width: plane + 'px', height: plane * ratio + 'px' });
                    [photo, image].forEach((node) => Object.assign(node.style, { transformOrigin: '0 0', willChange: 'transform' }));
                }
                set(photo, left, low - drop, across, down);
                set(image, x / across, y / down, 1 / across, 1 / down);
                tie(left, low);
                cable(left + x + plane / 2, low);
                return scale;
            },
            rest() {
                flying = false;
                Object.assign(image.style, { left: '', top: '', width: '', height: '' });
                [photo, image].forEach((node) => Object.assign(node.style, { transform: '', transformOrigin: '', willChange: '' }));
                tie(0, drop);
                cable(wide / 2 + shift, drop);
            }
        };
    }

    /* ------------------------------------------------------------------
       The wire. It hangs in spans between pins, each span a parabola:
           y(u) = pin + (sag + ripple) * 4u(1 - u)
       Letters and prints are pendulums tied to it. The page's vertical
       scroll slides the whole track sideways, up to the last pin at the
       right edge. There the wire turns down and leaves the stage.
    ------------------------------------------------------------------ */
    const wire = (function () {
        const scene = $('.scene'), stage = $('.stage'), track = $('.track'), svg = $('.wire');
        const paths = [$('.wire-base'), $('.wire-live')], falls = [$('.fall-base'), $('.fall-live')];
        const pinsPath = $('.wire-pins'), head = $('.wire-head'), lit = $('#live-part rect');
        const title = $('h1'), glyphs = $$('.glyph'), prints = $$('.print');
        let W = 0, H = 0, edge = 0, length = 0, end = 0, pinY = 0, sceneTop = 0;
        let current = 0, speed = 0, clock = Infinity;
        let spans = [], items = [], live = false, opened = false;

        // Where each letter is tied: x as a share of its width, y as a share of the font size below its own top
        const TIES = { A: [0.5, 0], r: [0.24, 0], p: [0.2, 0], i: [0.5, 0], t: [0.42, 0], Y: [0.5, 0.36], a: [0.5, 0], d: [0.83, 0], v: [0.5, 0.36] };

        const threads = glyphs.map(() => {
            const thread = document.createElement('span');
            thread.className = 'thread';
            return thread;
        });
        const ties = prints.map((print) => hanger($('.hang', print)));

        function spanAt(x) { return spans.find((span) => x <= span.to) || spans[spans.length - 1]; }
        function curve(span, x) {
            const u = clamp((x - span.from) / (span.to - span.from), 0, 1);
            return 4 * u * (1 - u);
        }

        function measure() {
            W = stage.clientWidth;
            H = stage.clientHeight;
            edge = parseFloat(getComputedStyle($('.site-header')).paddingRight);
            pinY = Math.max(H * 0.115, 76);
            const intro = $('.intro').offsetWidth;

            spans = [{ from: -W * 0.06, to: intro, sag: H * 0.07 }];
            prints.forEach((print, i) => {
                const from = spans[spans.length - 1].to;
                spans.push({ from, to: from + print.offsetWidth, sag: H * (i === prints.length - 1 ? 0.05 : 0.065) });
            });
            spans.forEach((span) => { span.ripple = span.pull = span.left = span.right = 0; });
            end = spans[spans.length - 1].to;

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
                ties[i].fit(hang.offsetTop - rest);
                const signs = $$('.sign', hang).map((node) => ({ node, tall: node.offsetHeight, angle: 0, turn: 0 }));
                items.push({ node: hang, print, signs, tie: ties[i], x, span, share: curve(span, x), stiff: 36, damp: 3.2, lean: 0.00006, reach: hang.offsetWidth / 2 });
            });
            items.forEach((item, i) => {
                item.angle = old[i] ? old[i].angle : 0;
                item.turn = old[i] ? old[i].turn : 0;
            });

            length = Math.max(0, end - W + edge);
            scene.style.height = H + length + 'px';
            sceneTop = scene.getBoundingClientRect().top + scrollY;
            current = clamp(page.at - sceneTop, 0, length);
        }

        // The opening: the line is hauled up from below with the name already on it. Every pin
        // follows the one before it a moment later, so a wave runs through the letters.
        function haul() {
            clock = 0;
            items.forEach((item, i) => { item.angle = item.print ? 0.07 : 0.1 * Math.sin(i * 2.1 + 0.6); item.turn = 0; });
        }
        // How far below its place the n-th pin still is: a damped spring, from 0 to 1.6 seconds
        const LATE = 0.17, CALM = 4.4, WAVE = 2.75;
        function below(n) {
            const t = clock - n * LATE;
            if (t <= 0) return H * 1.04;
            const far = H * 1.04 * Math.exp(-CALM * t) * (Math.cos(WAVE * t) + CALM / WAVE * Math.sin(WAVE * t));
            return Math.abs(far) < 0.05 ? 0 : far;
        }

        function move(dt) {
            const before = current;
            current = clamp(page.at - sceneTop, 0, length);
            speed = (current - before) / dt;
        }
        function step(dt) {
            let busy = false;
            if (clock < Infinity) {
                clock += dt;
                if (clock > 2.4) clock = Infinity;
                busy = true;
            }
            spans.forEach((span) => {
                span.pull += (-190 * span.ripple - 4.2 * span.pull) * dt;
                span.ripple += span.pull * dt;
                if (Math.abs(span.ripple) > 0.08 || Math.abs(span.pull) > 1) busy = true;
                else span.ripple = span.pull = 0;
            });
            items.forEach((item) => {
                const lean = clamp(-speed * item.lean, -0.2, 0.2); // it trails behind when the line moves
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

        // How far a place on the wire is from where it hangs at rest
        function lift(span, x) {
            const u = clamp((x - span.from) / (span.to - span.from), 0, 1);
            return span.left + (span.right - span.left) * u + span.ripple * 4 * u * (1 - u);
        }

        // How far down the current has come, measured from the top of the stage, once the page scrolls on past the last pin
        function depth() {
            const past = page.at - sceneTop - length;
            if (past <= 0) return pinY;
            const ease = Math.min(1, past / (H * 0.8));
            return past + pinY + (H * 0.8 - pinY) * ease * (2 - ease);
        }

        function draw() {
            track.style.transform = `translate3d(${-current}px,0,0)`;
            let line = '', pins = '';
            spans.forEach((span, i) => {
                span.left = clock < Infinity ? below(i) : 0;
                span.right = clock < Infinity ? below(i + 1) : 0;
                const a = span.from - current, b = span.to - current, y1 = pinY + span.left, y2 = pinY + span.right;
                if (b < -40 || a > W + 40) return;
                const bend = (y1 + y2) / 2 + 2 * (span.sag + span.ripple);
                line += `M${a.toFixed(1)} ${y1.toFixed(1)}Q${((a + b) / 2).toFixed(1)} ${bend.toFixed(1)} ${b.toFixed(1)} ${y2.toFixed(1)}`;
                pins += `M${(b - 6).toFixed(1)} ${y2.toFixed(1)}a6 6 0 1 0 12 0a6 6 0 1 0-12 0`;
            });
            paths.forEach((path) => path.setAttribute('d', line));
            pinsPath.setAttribute('d', pins);

            // The current runs ahead of the scroll and lights each print it reaches
            const share = length ? current / length : 0;
            const front = W * 0.1 + (W * 0.9 - edge) * Math.min(1, share * 6);
            const x = current + front, span = spanAt(x), low = depth(), turn = end - current;
            const falling = low > pinY;
            lit.setAttribute('width', (falling ? W : front).toFixed(1));
            head.setAttribute('cx', (falling ? turn : front).toFixed(1));
            head.setAttribute('cy', (falling ? low : pinY + lift(span, x) + span.sag * curve(span, x)).toFixed(1));
            head.style.visibility = low > H - 6 ? 'hidden' : '';
            // The first part of the string that goes on below the stage
            const bow = run.bow((H - pinY) / Math.max(1, run.first() - sceneTop - length - pinY));
            falls[0].setAttribute('d', turn < W + 40 ? `M${turn.toFixed(1)} ${pinY}Q${(turn + bow.bend).toFixed(1)} ${((H + pinY) / 2).toFixed(1)} ${(turn + bow.end).toFixed(1)} ${H + 1}` : '');
            falls[1].setAttribute('d', falling ? falls[0].getAttribute('d') : '');
            falls[1].style.strokeDasharray = low < H ? `${((low - pinY) / (H + 1 - pinY)).toFixed(4)} 2` : '';

            items.forEach((item) => {
                const place = item.x - current;
                if (item.print) item.print.classList.toggle('lit', place < front);
                if (place < -W * 0.6 || place > W * 1.6) return;
                const y = lift(item.span, item.x);
                item.node.style.transform = `translate3d(0,${y.toFixed(2)}px,0) rotate(${item.angle.toFixed(4)}rad)`;
                if (item.tie && item.tie.image) item.tie.drift(clamp(place / W - 0.5, -1, 1) * 0.05);
                (item.signs || []).reduce((shift, sign) => {
                    const bend = sign.angle - item.angle;
                    sign.node.style.transform = `translate3d(${shift.toFixed(2)}px,0,0) rotate(${bend.toFixed(4)}rad)`;
                    return shift - Math.sin(bend) * sign.tall;
                }, 0);
            });
        }

        const goTo = (x, smooth) => page.to(sceneTop + clamp(x, 0, length), smooth);
        const itemOf = (print) => items.find((entry) => entry.print === print);
        // How a photo hangs in the window right now
        function pose(print) {
            const item = itemOf(print);
            if (item) return Object.assign(item.tie.pose(), { x: item.x - current, y: stage.getBoundingClientRect().top + pinY + item.span.sag * item.share + lift(item.span, item.x), angle: item.angle, turn: item.turn, lit: print.classList.contains('lit') });
            const box = $('.photo', print).getBoundingClientRect();
            return { x: box.left + box.width / 2, y: box.top, wide: box.width, tall: box.height, drop: 0, plane: box.width, left: 0, top: 0, angle: 0, turn: 0, lit: true };
        }
        // It comes back to its hook with the swing it still has, and the wire gives a little
        function land(print, angle, turn) {
            const item = itemOf(print);
            if (item) { Object.assign(item, { angle, turn }); item.span.pull += 190; }
        }
        function showPrint(print, smooth) {
            const item = itemOf(print);
            if (item) goTo(item.x - W / 2, smooth);
            else print.scrollIntoView({ block: 'center' });
        }
        // Left and right arrow keys step from one hanging thing to the next
        function stride(way) {
            const stops = [0, ...items.filter((item) => item.print).map((item) => clamp(item.x - W / 2, 0, length))];
            const next = way > 0 ? stops.find((stop) => stop > current + 20) : [...stops].reverse().find((stop) => stop < current - 20);
            if (!live || next === undefined || scrollY > sceneTop + length + H * 0.3) return false;
            goTo(next, true);
            return true;
        }

        function start() {
            live = true;
            scene.classList.add('live');
            glyphs.forEach((glyph, i) => glyph.append(threads[i]));
            prints.forEach((print, i) => $('.hang', print).prepend(ties[i].node));
            measure();
            if (!opened && scrollY < innerHeight * 0.5) { haul(); scene.classList.add('opening'); }
            opened = true;
            draw();
            // From here on the photos and captions may fade
            requestAnimationFrame(() => requestAnimationFrame(() => scene.classList.add('ready')));
        }
        function stop() {
            live = false;
            scene.classList.remove('live', 'ready', 'opening');
            scene.style.height = '';
            track.style.transform = '';
            threads.concat(ties.map((tie) => tie.node)).forEach((node) => node.remove());
            items.forEach((item) => {
                item.node.style.transform = '';
                if (item.tie && item.tie.image) item.tie.image.style.transform = '';
                (item.signs || []).forEach((sign) => { sign.node.style.transform = ''; });
            });
            items = [];
            clock = Infinity;
        }
        function fit(again) {
            // Very short screens, reduced motion and browsers from before 2022 get the plain page
            const want = !still.matches && innerHeight >= 480 && CSS.supports('height', '1svh');
            if (want && !live) start();
            else if (!want && live) stop();
            else if (live && (again || stage.clientWidth !== W || stage.clientHeight !== H)) { measure(); draw(); }
            root.classList.remove('wait');
        }

        // Pointer: brushing a letter or a print swings it, crossing the wire plucks it.
        // Dragging or swiping sideways pulls the line along.
        let last = null, drag = null, moved = false;
        stage.addEventListener('pointermove', (event) => {
            if (!live) return;
            const x = event.clientX + current, y = event.clientY, mouse = event.pointerType === 'mouse';
            if (drag && drag.id === event.pointerId) {
                const dx = event.clientX - drag.x, time = Math.max(1, event.timeStamp - drag.time);
                drag.speed += ((event.clientX - drag.last) / time * 1000 - drag.speed) * 0.4;
                drag.last = event.clientX;
                drag.time = event.timeStamp;
                if (Math.abs(dx) > (mouse ? 5 : 9) && !moved) {
                    moved = true;
                    if (mouse) stage.classList.add('dragging');
                    else stage.setPointerCapture(event.pointerId);
                }
                if (moved) page.hold(clamp(drag.scroll - dx * drag.gear, sceneTop, sceneTop + length));
            } else if (last && mouse) {
                const dx = clamp(x - last.x, -60, 60);
                items.forEach((item) => {
                    if (Math.abs(x - item.x) > item.reach) return;
                    const box = item.node.getBoundingClientRect();
                    if (y > box.top && y < box.bottom) item.turn -= dx * (item.print ? 0.0022 : 0.016);
                });
                const span = spanAt(x), at = pinY + (span.sag + span.ripple) * curve(span, x);
                if ((last.y - at) * (y - at) < 0) span.pull += clamp((y - last.y) * 9, -260, 260);
                loop.wake();
            }
            last = mouse ? { x, y } : null;
        }, { passive: true });
        stage.addEventListener('pointerleave', () => { last = null; });
        stage.addEventListener('pointerdown', (event) => {
            moved = false;
            if (!live || event.button) return;
            drag = { id: event.pointerId, x: event.clientX, last: event.clientX, scroll: scrollY, speed: 0, time: event.timeStamp, gear: event.pointerType === 'mouse' ? 1.4 : 1.7 };
        });
        function letGo(event) {
            if (!drag || drag.id !== event.pointerId) return;
            if (moved && event.type === 'pointerup' && event.timeStamp - drag.time < 80) page.fling(-drag.speed * drag.gear);
            drag = null;
            stage.classList.remove('dragging');
        }
        ['pointerup', 'pointercancel'].forEach((name) => addEventListener(name, letGo));
        stage.addEventListener('click', (event) => {
            if (moved) { event.preventDefault(); event.stopPropagation(); moved = false; }
        }, true);

        // Tabbing to a project slides it into view
        stage.addEventListener('focusin', (event) => {
            const print = event.target.closest('.print');
            if (live && print && event.target.matches(':focus-visible')) showPrint(print, false);
        });

        return {
            fit, move, step, draw, pose, land, showPrint, goTo, stride,
            isLive: () => live,
            first: () => items[glyphs.length].x - W / 2,
            near: () => live && page.at < sceneTop + length + H + 40,
            // Where the stage ends on the page, and how far down the page the current has come
            foot: () => sceneTop + length + H,
            reach: () => sceneTop + length + depth(),
            right: () => W - edge
        };
    })();

    /* ------------------------------------------------------------------
       The last sentence, letter by letter, numbered from its full stop,
       so the current can light them in turn
    ------------------------------------------------------------------ */
    const heading = (function () {
        const title = $('.contact h2'), text = title.textContent;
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
        const letters = $$('i', title).reverse(), stop = letters[0];
        return {
            letters,
            // The middle of the full stop, on the page
            point() {
                const box = stop.getBoundingClientRect(), high = parseFloat(getComputedStyle(title).fontSize);
                const ink = document.createElement('canvas').getContext('2d');
                ink.font = '800 ' + high + "px 'Plus Jakarta Sans', system-ui, sans-serif";
                const full = ink.measureText('.');
                const line = (box.height + full.fontBoundingBoxAscent - full.fontBoundingBoxDescent) / 2;
                return {
                    x: box.left + (full.actualBoundingBoxRight - full.actualBoundingBoxLeft) / 2,
                    y: box.top + scrollY + line - full.actualBoundingBoxAscent / 2,
                    size: full.actualBoundingBoxAscent
                };
            }
        };
    })();

    /* ------------------------------------------------------------------
       The same wire, further down the page. From the last pin it hangs
       along the right side and holds the facts, sweeps into the chip and
       ends in the full stop of the last sentence. Whatever is tied to it
       lights up when the current gets there, and goes dim when it leaves.
    ------------------------------------------------------------------ */
    const run = (function () {
        const main = $('main'), facts = $$('.facts li'), chip = $('.chip'), contact = $('.contact');
        const svg = shape('svg', { class: 'run', 'aria-hidden': 'true' });
        const nodes = shape('path', { class: 'run-nodes' }), head = shape('circle', { class: 'wire-head', r: '5' });
        let parts = [], marks = [], x = 0, front = -1, end = 0, shown = false, last = null, moving = false;
        main.append(svg);

        // One stretch of wire between two heights. Hanging ones can be plucked
        function stretch(from, to, d) {
            const base = shape('path', { class: 'wire-base' }, svg), live = shape('path', { class: 'wire-live', pathLength: '1' }, svg);
            const part = { from, to, base, live, share: -1, ripple: 0, pull: 0, points: null };
            if (d) {
                [base, live].forEach((path) => path.setAttribute('d', d));
                const long = base.getTotalLength();
                part.points = Array.from({ length: 41 }, (_, i) => base.getPointAtLength(long * i / 40));
            }
            parts.push(part);
            return part;
        }
        // The first stretch belongs to the string that starts at the last pin, above the end of the stage
        function bend(part) {
            const bow = part === parts[0] && api.bow(api.split);
            const d = bow
                ? `M${(x + bow.end).toFixed(1)} ${part.from}Q${(x + bow.rest).toFixed(1)} ${(part.from + part.to) / 2} ${x} ${part.to}`
                : `M${x} ${part.from}Q${(x + part.ripple * 2).toFixed(1)} ${(part.from + part.to) / 2} ${x} ${part.to}`;
            part.base.setAttribute('d', d);
            part.live.setAttribute('d', d);
        }

        function fit() {
            svg.replaceChildren();
            parts = [];
            front = -1;
            shown = wire.isLive();
            root.classList.toggle('wired', shown);
            const y = (node) => node.getBoundingClientRect().top + scrollY;
            if (!shown) { [...facts, ...$$('.pins li')].forEach((node) => node.classList.add('lit')); contact.classList.add('live'); return; }
            x = wire.right();
            // Rows and pins, in the order the current reaches them
            marks = [...facts.map((node) => ({ node, y: y(node) })), ...$$('.pins li').map((node, i) => ({ node, y: y(node) + node.offsetHeight / 2, lead: $$('.chip-leads .live')[i] }))];
            const rows = marks.slice(0, facts.length).map((mark) => mark.y);
            const foot = wire.foot(), low = y($('.facts')) + $('.facts').offsetHeight;
            const body = $('.chip-body'), box = body.getBoundingClientRect(), stop = heading.point();
            const middle = box.left + box.width / 2, top = box.top + scrollY, under = top + box.height, notch = parseFloat(getComputedStyle(body).getPropertyValue('--notch'));
            [foot, ...rows].forEach((from, i, all) => bend(stretch(from, i + 1 < all.length ? all[i + 1] : low)));
            const sweep = (x1, y1, x2, y2, hang) => `M${x1} ${y1}C${x1} ${y1 + (y2 - y1) * hang} ${x2} ${y2 - (y2 - y1) * hang} ${x2} ${y2}`;
            stretch(low, top + notch, sweep(x, low, middle, top + notch, 0.62));
            stretch(under, stop.y, sweep(middle, under, stop.x, stop.y - stop.size / 2, 0.6));
            end = stop.y;
            nodes.setAttribute('d', rows.map((row) => `M${x - 5} ${row}a5 5 0 1 0 10 0a5 5 0 1 0-10 0`).join(''));
            svg.append(nodes, head);
            draw();
        }

        function draw() {
            if (!shown) return;
            const now = wire.reach();
            if (now === front) return;
            front = now;
            let spot = null;
            parts.forEach((part) => {
                const share = clamp((now - part.from) / (part.to - part.from), 0, 1);
                if (share > 0 && share < 1) {
                    const at = part.points && share * 40, a = part.points && part.points[Math.floor(at)], b = part.points && part.points[Math.floor(at) + 1];
                    spot = a ? { x: a.x + (b.x - a.x) * (at % 1), y: a.y + (b.y - a.y) * (at % 1) } : { x, y: now };
                }
                if (share === part.share) return;
                part.share = share;
                part.live.style.visibility = share ? '' : 'hidden';
                part.live.style.strokeDasharray = share < 1 ? `${share.toFixed(4)} 2` : '';
            });
            marks.forEach((mark) => {
                const lit = now >= mark.y;
                if (lit === mark.lit) return;
                mark.lit = lit;
                mark.node.classList.toggle('lit', lit);
                if (mark.lead) mark.lead.classList.toggle('pulse', lit);
            });
            head.style.visibility = spot && now > wire.foot() - 6 ? '' : 'hidden';
            if (spot) { head.setAttribute('cx', spot.x.toFixed(1)); head.setAttribute('cy', spot.y.toFixed(1)); }
            contact.classList.toggle('live', now >= end);
        }

        // Crossing the wire with the mouse makes that stretch tremble
        main.addEventListener('pointermove', (event) => {
            if (!shown || event.pointerType !== 'mouse' || still.matches) return;
            const now = { x: event.clientX, y: event.clientY + scrollY };
            if (last && (last.x - x) * (now.x - x) < 0) {
                const part = parts.find((part) => !part.points && now.y > part.from && now.y < part.to);
                if (part) { part.pull += clamp((now.x - last.x) * 9, -260, 260); loop.wake(); }
            }
            last = now;
        }, { passive: true });
        main.addEventListener('pointerleave', () => { last = null; });

        const api = {
            fit,
            split: 0,
            step(dt) {
                let busy = false;
                parts.forEach((part) => {
                    if (part.points || (!part.ripple && !part.pull)) return;
                    for (let i = 0; i < 3; i++) {
                        part.pull += (-190 * part.ripple - 4.2 * part.pull) * dt / 3;
                        part.ripple += part.pull * dt / 3;
                    }
                    if (Math.abs(part.ripple) < 0.08 && Math.abs(part.pull) < 1) part.ripple = part.pull = 0;
                    else busy = true;
                    bend(part);
                });
                draw();
                return busy;
            },
            // How the string from the last pin bends, cut at a share of its length
            bow(share) {
                api.split = share;
                const full = parts[0] ? parts[0].ripple * 2 : 0;
                return { bend: full * share, end: 2 * share * (1 - share) * full, rest: full * (1 - share) };
            },
            first: () => parts[0] ? parts[0].to : Infinity,
            // Does the current reach the end of the wire?
            done: () => !shown || front >= end
        };
        return api;
    })();

    /* ------------------------------------------------------------------
       Skills: a chip with a leg for each one. Touch a leg and the chip
       says where it was used.
    ------------------------------------------------------------------ */
    const skills = (function () {
        const chip = $('.chip'), body = $('.chip-body'), core = $('.chip-core'), leads = $('.chip-leads');
        const PLACES = {
            'Smart Rider': '#smart-helmet', ChronoFact: '#chronofact', 'Smart Kitchen': '#smart-kitchen',
            'Luxe Wear': 'https://github.com/arpityadav626/luxe-wear', 'Monolith Villa': 'https://monolith-villa.vercel.app/'
        };
        const pins = $$('.pins li').map((node, i) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = node.textContent;
            button.setAttribute('aria-pressed', 'false');
            node.replaceChildren(button);
            return { node, button, places: node.dataset.used.split(', '), base: shape('path', {}, leads), live: shape('path', { class: 'live', pathLength: '1' }) };
        });
        leads.append(...pins.map((pin) => pin.live));
        let chosen = null;

        function choose(pin) {
            if (pin === chosen) return;
            if (chosen) mark(chosen, false);
            chosen = pin;
            mark(pin, true);
            chip.classList.add('asked');
            core.replaceChildren(...pin.places.map((name, i) => {
                const href = PLACES[name], node = document.createElement(href ? 'a' : 'span');
                node.textContent = name;
                node.style.setProperty('--i', i);
                if (href) node.href = href;
                if (href && href[0] !== '#') { node.target = '_blank'; node.rel = 'noopener noreferrer'; }
                return node;
            }));
        }
        function mark(pin, on) {
            pin.node.classList.toggle('chosen', on);
            pin.live.classList.toggle('chosen', on);
            pin.button.setAttribute('aria-pressed', String(on));
        }
        pins.forEach((pin) => {
            pin.button.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') choose(pin); });
            pin.button.addEventListener('focus', () => { if (pin.button.matches(':focus-visible')) choose(pin); });
            pin.button.addEventListener('click', () => choose(pin));
        });

        // The leads run from each leg to the core, like the frame inside a real chip
        function fit() {
            const wide = body.clientWidth, high = body.clientHeight, inner = core.offsetWidth, tall = core.offsetHeight, top = body.getBoundingClientRect().top;
            pins.forEach((pin, i) => {
                const box = pin.node.getBoundingClientRect(), y = box.top + box.height / 2 - top, right = box.left > body.getBoundingClientRect().left;
                const row = right ? i - pins.length / 2 : i, rows = pins.length / 2;
                const goal = high / 2 - tall / 2 + tall * (row + 0.5) / rows, gap = (wide - inner) / 2, side = (x) => (right ? wide - x : x).toFixed(1);
                const d = `M${side(0)} ${y.toFixed(1)}H${side(gap * 0.3)}L${side(gap * 0.8)} ${goal.toFixed(1)}H${side(gap)}`;
                pin.base.setAttribute('d', d);
                pin.live.setAttribute('d', d);
            });
        }
        return { fit };
    })();

    /* ------------------------------------------------------------------
       Soft sounds, made on the spot: there are no audio files. Nothing
       plays before something is touched, and the audio goes back to sleep
       after a few quiet seconds.
    ------------------------------------------------------------------ */
    const sound = (function () {
        const Engine = window.AudioContext || window.webkitAudioContext;
        const buttons = $$('.sound');
        // Two and a half octaves of a pentatonic scale, so any notes sound good together
        const SCALE = [220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26, 739.99, 880, 987.77, 1174.66];
        let audio = null, out = null, noise = null, on = true, timer = 0, knocked = 0;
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
            if (!ready()) return;
            const at = audio.currentTime + 0.005 + (wait || 0), pitch = SCALE[clamp(key, 0, SCALE.length - 1)];
            const level = loud * Math.pow(440 / pitch, 0.3);
            tone(at, pitch, pitch, level * 0.34, 1.1);
            tone(at, pitch * 2, pitch * 2, level * 0.045, 0.5);
            tone(at, pitch * 4, pitch * 4, level * 0.07, 0.14);
        }
        function click(loud, pitch) {
            const puff = audio.createBufferSource(), band = audio.createBiquadFilter(), level = audio.createGain();
            puff.buffer = noise;
            band.type = 'bandpass';
            band.frequency.value = pitch;
            band.Q.value = 0.9;
            level.gain.value = loud;
            puff.connect(band).connect(level).connect(out);
            puff.start(audio.currentTime + 0.005);
        }

        function label() {
            buttons.forEach((button) => {
                button.setAttribute('aria-checked', String(on));
                button.lastElementChild.textContent = on ? 'on' : 'off';
            });
        }
        label();
        buttons.forEach((button) => button.addEventListener('click', () => {
            on = !on;
            try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch (error) { /* storage blocked */ }
            label();
            if (on) { sound.open(); note(7, 0.7); } else sleep();
        }));
        document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); });

        return {
            note,
            // Browsers allow sound only from a click, a tap or a key, so this runs inside those
            open() {
                if (!Engine) return;
                buttons.forEach((button) => { button.hidden = false; });
                if (on && !audio) build();
                ready();
            },
            // A click, a thud, and two notes that climb with every catch
            plugged(key) {
                if (!ready()) return;
                click(0.8, 1900);
                tone(audio.currentTime + 0.005, 210, 92, 0.45, 0.13);
                note(key, 0.55, 0.06);
                note(key + 2, 0.5, 0.15);
            },
            pulled() {
                if (!ready()) return;
                click(0.4, 1200);
                tone(audio.currentTime + 0.005, 180, 330, 0.22, 0.08);
            },
            over() { [7, 5, 2, 0].forEach((key, i) => note(key, 0.5, i * 0.13)); },
            chord(keys) { keys.forEach((key, i) => note(key, 0.4, i * 0.12)); },
            // A switch closes
            snap(force) {
                if (!ready()) return;
                click(0.6 * force, 1700);
                tone(audio.currentTime + 0.005, 190, 105, 0.3 * force, 0.09);
            },
            // The plug hits the floor or a wall
            knock(force) {
                const now = performance.now();
                if (now - knocked < 80 || !ready()) return;
                knocked = now;
                click(0.45 * force, 900);
            }
        };
    })();

    /* ------------------------------------------------------------------
       Catch the box. The plug hangs from the full stop of the last
       sentence, or from the Send button on phones. Plug it in and the box
       wakes up, charges and runs away. The orange in the cable is the time
       left to plug it in again.
    ------------------------------------------------------------------ */
    const game = (function () {
        const contact = $('.contact'), bench = $('.bench'), plug = $('.plug'), send = $('.send button');
        const count = $('.count'), note = $('.bench-note'), cord = $('.lead-base'), live = $('.lead-live');
        const LINKS = 18, GRAVITY = 2600, DOWN = Math.PI / 2, DEEP = 27;
        const point = () => ({ x: 0, y: 0, vx: 0, vy: 0, ox: 0, oy: 0 });
        const rope = Array.from({ length: LINKS + 1 }, point);
        const tail = rope[LINKS], nose = point(), body = [tail, nose], all = [...rope, nose], base = rope[0];

        let W = 0, floor = 0, unit = 1, size = 97, rest = 100, form = '';
        let mode = 'free'; // the plug: free, held, going or in
        let length = 100, reel = 0, angle = DOWN, spin = 0, power = 0;
        let hand = null, trip = null, shy = false, thrown = 0, quiet = 0, visible = false;
        let state = 'idle'; // the round: idle, caught, run, over or thanks
        let caught = 0, best = 0, fuel = 1, timer = 0, turn = 0, speed = 0, phase = 0, jump = 0, wary = 0;
        try { best = Number(localStorage.getItem('catches')) || 0; } catch (error) { /* storage blocked */ }

        /* ---- The box: a face, a battery and two feet ---- */
        const box = (function () {
            const node = $('.box'), svg = $('svg', node), looks = $('.box-looks'), level = $('.box-level'), feet = $$('.box-foot');
            const [, , wide, high] = svg.getAttribute('viewBox').split(' ').map(Number), tall = Number(level.getAttribute('height'));
            let look = 'asleep';
            const box = {
                node, x: 0, top: 0, wide: 0, lift: 0, tilt: 0, charge: 0, open: true,
                measure() { box.wide = node.offsetWidth; box.high = box.wide * high / wide; },
                draw(next, x, y) {
                    box.top = floor - box.high + box.lift;
                    node.style.transform = `translate3d(${(box.x - box.wide / 2).toFixed(2)}px,${box.lift.toFixed(2)}px,0) rotate(${box.tilt.toFixed(4)}rad)`;
                    level.style.transform = `translateY(${((1 - clamp(box.charge, 0, 1)) * tall).toFixed(2)}px)`;
                    looks.style.transform = `translate(${clamp((x - box.x) / 60, -4, 4).toFixed(1)}px,${clamp((y - box.top - 40) / 60, -3, 3).toFixed(1)}px)`;
                    const running = state === 'run' && !box.lift;
                    feet.forEach((foot, i) => { foot.style.transform = running ? `translateY(${(-Math.max(0, Math.sin(phase + i * Math.PI)) * 7).toFixed(1)}px)` : ''; });
                    node.classList.toggle('bright', box.charge > 0.55);
                    if (next !== look) { node.classList.replace(look, next); look = next; }
                },
                squash(force) {
                    if (still.matches) return;
                    svg.animate([
                        { transform: 'none' },
                        { transform: `scale(${1 + 0.07 * force}, ${1 - 0.1 * force})`, offset: 0.22 },
                        { transform: `scale(${1 - 0.03 * force}, ${1 + 0.05 * force})`, offset: 0.55 },
                        { transform: 'none' }
                    ], { duration: 420, easing: 'ease-out' });
                }
            };
            return box;
        })();

        function measure() {
            const area = bench.getBoundingClientRect(), out = send.getBoundingClientRect(), stop = heading.point();
            W = bench.clientWidth;
            floor = bench.clientHeight;
            unit = plug.offsetWidth / 100;
            size = 97 * unit;
            box.measure();
            if (stop.x + 20 < out.left) {
                base.x = stop.x - area.left;
                base.y = stop.y - scrollY - area.top;
            } else {
                base.x = out.left - area.left + out.width / 2;
                base.y = out.bottom - area.top;
            }
            // The plug hangs just high enough for the box to pass below it
            rest = Math.max(30, floor - box.high - 30 * unit - size - base.y);
        }

        /* ---- The cable. Predict, satisfy the lengths, read the speed back ---- */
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
            else if (mode === 'in') sit();

            // The cable pays out while it is pulled and winds itself back when let go
            const far = Math.hypot(tail.x - base.x, tail.y - base.y);
            if (free && thrown > 0) { length = Math.max(length, far * 1.04); reel = 0; }
            else if (free) {
                const firm = length < rest ? 130 : 46;
                reel = Math.max(-1050, reel + ((rest - length) * firm - reel * 1.3 * Math.sqrt(firm)) * dt);
                length = Math.max(20, length + reel * dt);
                if (length < rest) length = Math.min(length, Math.max(20, far * 1.03 + 8)); // stays taut while it falls
            } else {
                const need = Math.max(rest, far * 1.06 + 30);
                length = Math.max(far, length + (need - length) * (1 - Math.exp(-dt * 20)));
                reel = 0;
            }

            const part = length / LINKS, heavy = free ? 0.14 : 0;
            for (let round = 0; round < 12; round++) {
                for (let i = LINKS; i > 0; i--) link(rope[i - 1], rope[i], part, i === 1 ? 0 : 1, i === LINKS ? heavy : 1);
                for (let i = 1; i < LINKS; i++) {
                    const p = rope[i], next = rope[i + 1], before = rope[i - 1];
                    // Not farther from the start than its share of cable, and no sharp folds
                    if (Math.hypot(p.x - base.x, p.y - base.y) > part * i) link(base, p, part * i, 0, 1);
                    if (Math.hypot(next.x - before.x, next.y - before.y) < part * 1.45) link(before, next, part * 1.45, i === 1 ? 0 : 1, i === LINKS - 1 ? heavy : 1);
                }
                if (free) {
                    if (Math.hypot(tail.x - base.x, tail.y - base.y) > length) link(base, tail, length, 0, 1); // the cable itself never stretches
                    link(tail, nose, size, 1, 1);
                    // A stiff sleeve: the cable can bend at the plug, but not fold
                    [0.97, 0.94].forEach((firm, i) => {
                        const p = rope[LINKS - 1 - i], open = (part * (i + 1) + size) * firm;
                        if (Math.hypot(nose.x - p.x, nose.y - p.y) < open) link(p, nose, open, 1, heavy);
                    });
                } else {
                    // In the hand or the box the cable leaves the plug in line with it
                    [0.5, 0.25, 0.1].forEach((firm, i) => {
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
                fastest = Math.max(fastest, Math.abs(p.vx), Math.abs(p.vy));
            });
            if (free) {
                const before = angle;
                angle = Math.atan2(nose.y - tail.y, nose.x - tail.x);
                spin = clamp(Math.atan2(Math.sin(angle - before), Math.cos(angle - before)) / dt, -30, 30);
                if (thrown > 0) {
                    // A thrown or dropped plug that comes down on the box goes in
                    thrown -= dt;
                    if (over(nose.x, nose.y) && nose.vy > -80) go(0.1);
                } else if (fastest < 14) all.forEach((p) => { p.x += (base.x - p.x) * Math.min(1, dt * 1.8); });
            }
            quiet = fastest < 1.5 && Math.abs(spin) < 0.03 && (!free || Math.abs(rest - length) < 0.4) && mode !== 'going' ? quiet + dt : 0;
        }
        // Floor and side walls for the loose plug
        function hit(p) {
            const low = floor - 21 * unit * Math.abs(Math.cos(angle)) - 1, wall = p.x < 8 || p.x > W - 8;
            const blow = Math.max(p.y > low ? p.vy : 0, wall ? Math.abs(p.vx) : 0);
            if (p.y > low) { p.y = low; p.vy = p.vy > 60 ? -0.36 * p.vy : 0; p.vx *= 0.82; }
            if (wall) { p.x = clamp(p.x, 8, W - 8); p.vx *= -0.45; }
            if (blow > 260) sound.knock(Math.min(1, blow / 1500));
            const fast = Math.hypot(p.vx, p.vy);
            if (fast > 2600) { p.vx *= 2600 / fast; p.vy *= 2600 / fast; }
        }

        /* ---- The plug on the box ---- */
        const over = (x, y) => box.open && !shy && Math.abs(box.x - x) < box.wide * 0.6 && y > box.top - 24 * unit;

        // In the hand it hangs nose down, and the socket below draws it in
        function carry(dt) {
            const goal = DOWN + clamp(-hand.vx * 0.0005, -0.6, 0.6);
            spin += ((goal - angle) * 170 - spin * 15) * dt;
            angle += spin * dt;
            hand.vx *= Math.exp(-dt * 6);
            // Held beyond its ends, the plug slides back under the hand
            const slip = 1 - Math.exp(-dt * 9);
            hand.along += (clamp(hand.along, 0, size) - hand.along) * slip;
            hand.side += (clamp(hand.side, -30, 30) - hand.side) * slip;
            const cos = Math.cos(angle), sin = Math.sin(angle);
            let x = clamp(hand.x - hand.along * cos + hand.side * sin, 6, W - 6);
            const y = Math.min(hand.y - hand.along * sin - hand.side * cos, floor - 6 * unit - sin * size);
            // Just pulled out, the box lets go of the plug until the hand turns back or has moved on
            const gone = Math.hypot(hand.x - hand.fromX, hand.y - hand.fromY);
            hand.gone = Math.max(hand.gone, gone);
            if (shy && (hand.path > 60 * unit || gone < hand.gone - 8 * unit)) shy = false;
            const tipX = x + cos * size, tipY = y + sin * size;
            if (box.open && !shy && Math.abs(box.x - tipX) < box.wide * 0.6) x += (box.x - tipX) * clamp((tipY - box.top + 80 * unit) / (70 * unit), 0, 1) * 0.7;
            pose(x, y);
            if (over(nose.x, nose.y)) go(nose.y > box.top + 14 * unit ? 0.13 : 0.07);
        }
        // On its own way: a short arc, then straight down into the socket, or onto the floor
        function go(time, x) {
            trip = {
                x: tail.x, y: tail.y, goal: x, angle: Math.atan2(Math.sin(angle), Math.cos(angle)), at: 0, time,
                arc: Math.min(110, 24 + Math.abs(box.x - tail.x) * 0.3) * (time > 0.15 ? 1 : 0.4)
            };
            mode = 'going';
            shy = false;
            thrown = spin = quiet = 0;
        }
        function travel(dt) {
            trip.at += dt;
            const share = Math.min(1, trip.at / trip.time), ease = share * share * (3 - 2 * share);
            const push = clamp((trip.at - trip.time) / 0.07, 0, 1), aim = trip.goal === undefined;
            const x = aim ? box.x : trip.goal, deep = (aim ? box.top : floor - box.high) + DEEP * unit - size;
            angle = trip.angle + (DOWN - trip.angle) * ease;
            pose(
                trip.x + (x - trip.x) * ease,
                trip.y + (deep - 30 * unit - trip.y) * ease - Math.sin(share * Math.PI) * trip.arc + 30 * unit * push * push
            );
            if (!aim && share === 1) {
                // A dive goes where the box was. Is it still there?
                if (Math.abs(box.x - x) < box.wide * 0.62 && box.open) trip.goal = undefined;
                else { sound.knock(0.6); loose(0, -420); }
            } else if (push === 1) plugIn();
        }
        function sit() {
            angle = DOWN;
            spin = 0;
            let out = 0;
            if (hand) {
                hand.fromY = clamp(hand.y, hand.fromY, box.top + 40 * unit);
                hand.fromX += box.x - tail.x;
                const pull = Math.max(hand.fromY - hand.y, Math.abs(hand.x - hand.fromX) * 0.5);
                if (pull > 40 * unit) { pullOut(); return; }
                out = Math.min(8, pull * 0.17) * unit;
            }
            pose(box.x, box.top + DEEP * unit - size - out);
        }
        function plugIn() {
            mode = 'in';
            if (hand) { hand.fromX = hand.x; hand.fromY = clamp(hand.y, tail.y, tail.y + size); }
            box.squash(1);
            box.open = true;
            box.lift = speed = jump = 0;
            if (navigator.vibrate && !still.matches) navigator.vibrate(12);
            contact.classList.add('powered');
            plug.setAttribute('aria-pressed', 'true');
            if (state === 'thanks') { sound.plugged(4); return; }
            if (still.matches) { state = 'caught'; timer = Infinity; box.charge = 1; say('Connected'); return; }
            if (state === 'run') caught += 1;
            else { caught = 0; say(''); }
            state = 'caught';
            timer = caught ? 0.55 : 0.9;
            fuel = 1;
            score();
            wave();
            sound.plugged(caught % 9);
        }
        function pullOut() {
            mode = 'held';
            shy = true;
            sound.pulled();
            contact.classList.remove('powered');
            plug.setAttribute('aria-pressed', 'false');
            if (hand) {
                hand.along = clamp(hand.fromY - tail.y, 0, size);
                hand.side = hand.fromX - tail.x;
                hand.fromX = hand.x; hand.fromY = hand.y;
                hand.gone = hand.path = 0;
            } else { shy = false; loose(-60, -760); }
            if (state === 'caught' && !still.matches) flee();
            else if (state !== 'run') { state = 'idle'; invite(); }
        }
        // Lets the plug go with a speed
        function loose(vx, vy) {
            mode = 'free';
            quiet = 0;
            body.forEach((p) => { p.vx = vx; p.vy = vy; });
            nose.vx -= Math.sin(angle) * size * spin;
            nose.vy += Math.cos(angle) * size * spin;
        }

        /* ---- The round ---- */
        const words = (n) => n + (n === 1 ? ' catch' : ' catches');
        // The words stand above the box, wherever it is
        function say(text) {
            note.textContent = text;
            const half = note.offsetWidth / 2 + 16;
            note.style.transform = `translate3d(${(clamp(box.x, half, W - half) - note.offsetWidth / 2).toFixed(1)}px,0,0)`;
        }
        const invite = () => say('Plug it in' + (best ? '. Your best: ' + words(best) : ''));
        function score() {
            if (count.textContent === String(caught)) return;
            count.textContent = caught;
            if (still.matches) return;
            count.animate([{ transform: 'translateY(14px)' }, { transform: 'none' }], { duration: 400, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
        }
        // Every catch runs through the sentence above, letter by letter
        function wave() {
            // The full stop stays where it is: it holds the wire
            heading.letters.slice(1).forEach((letter, i) => letter.animate([
                { transform: 'none' },
                { transform: 'translateY(-0.1em) rotate(-3deg)', offset: 0.35 },
                { transform: 'none' }
            ], { duration: 460, delay: i * 26, easing: 'ease-out' }));
        }
        function flee() {
            state = 'run';
            // A head start: it can't be caught again until it has got away
            wary = 0.42;
            turn = 0.7 + Math.random() * 0.5;
            speed = (box.x > W * 0.6 ? -1 : box.x < W * 0.4 ? 1 : Math.random() < 0.5 ? -1 : 1) * (380 + W * 0.75);
        }
        function end() {
            state = 'over';
            timer = 0.9;
            box.open = true;
            const better = caught > best;
            if (better) {
                best = caught;
                try { localStorage.setItem('catches', best); } catch (error) { /* storage blocked */ }
            }
            say((better && caught > 2 ? 'New best: ' : '') + words(caught) + '. Plug it in to try again.');
            sound.over();
        }
        function play(dt) {
            const wall = box.wide / 2 + 8;
            timer -= dt;
            if (state === 'caught' || state === 'thanks') {
                box.charge = Math.min(1, box.charge + dt * 5);
                if (timer <= 0 && state === 'caught') pullOut();
            } else if (state === 'run') {
                fuel -= dt / Math.max(1.25, 7 - caught * 0.36);
                box.charge = Math.max(0.12, fuel);
                turn -= dt;
                wary -= dt;
                box.open = wary < 0;
                const pace = Math.min(360 + W * 0.6, W * 0.17 + 60 + caught * (16 + W * 0.012));
                // It sees the plug coming, and sometimes slips away
                if (wary < -0.25 && Math.abs(nose.x - box.x) < box.wide * 1.5 && nose.y > box.top - 110) {
                    if (Math.random() < 0.55) { speed = (nose.x > box.x ? -1 : 1) * pace * 2; turn = 0.5 + Math.random() * 0.4; }
                    wary = 0;
                }
                if (turn <= 0) {
                    turn = 0.45 + Math.random() * 1.1;
                    if (Math.random() < 0.6) speed = -Math.sign(speed) * pace * 1.5;
                    if (Math.random() < 0.35 + caught * 0.02 && !box.lift) jump = -360;
                }
                speed += (Math.sign(speed) * pace - speed) * (1 - Math.exp(-dt * 4));
                box.x += speed * dt;
                if (box.x < wall || box.x > W - wall) { box.x = clamp(box.x, wall, W - wall); speed = -speed; }
                if (jump || box.lift < 0) {
                    jump += 1500 * dt;
                    box.lift = Math.min(0, box.lift + jump * dt);
                    if (!box.lift) { jump = 0; box.squash(0.6); }
                }
                phase += dt * (8 + Math.abs(speed) * 0.05);
                if (fuel <= 0) { fuel = 0; end(); }
            } else {
                box.charge = Math.max(0, box.charge - dt * 1.5);
                // Between rounds the current flows back into the cable
                if (timer <= 0) fuel = Math.min(1, fuel + dt * 1.6);
            }
            box.tilt += ((state === 'run' ? clamp(speed * 0.0004, -0.16, 0.16) : 0) - box.tilt) * (1 - Math.exp(-dt * 12));
            if (state !== 'run' && box.lift < 0) box.lift = Math.min(0, box.lift + 500 * dt);
        }
        const playing = () => state === 'run' || (state === 'caught' && !still.matches);

        function draw() {
            let line = `M${base.x.toFixed(1)} ${base.y.toFixed(1)}`;
            for (let i = 1; i < LINKS; i++) {
                const a = rope[i], b = rope[i + 1], half = i === LINKS - 1 ? 1 : 0.5;
                line += `Q${a.x.toFixed(1)} ${a.y.toFixed(1)} ${(a.x + (b.x - a.x) * half).toFixed(1)} ${(a.y + (b.y - a.y) * half).toFixed(1)}`;
            }
            cord.setAttribute('d', line);
            // The current comes down from the page and fills the cable
            const share = Math.min(power, fuel);
            live.style.visibility = share > 0.004 ? 'visible' : '';
            if (share > 0.004) { live.setAttribute('d', line); live.style.strokeDasharray = share < 1 ? `${share.toFixed(4)} 2` : ''; }
            plug.style.transform = `translate3d(${tail.x.toFixed(2)}px,${(tail.y - 25 * unit).toFixed(2)}px,0) rotate(${angle.toFixed(4)}rad)`;
            const look = state === 'run' ? (fuel < 0.35 ? 'worried' : 'fine') : mode === 'in' ? 'happy' : mode === 'held' && state !== 'over' ? 'fine' : 'asleep';
            box.draw(look, (tail.x + nose.x) / 2, (tail.y + nose.y) / 2);
        }

        /* ---- Hands and keys ---- */
        const spot = (event) => {
            const area = bench.getBoundingClientRect();
            return { x: event.clientX - area.left, y: event.clientY - area.top };
        };
        let carried = false;
        plug.addEventListener('pointerdown', (event) => {
            if (hand || event.button) return;
            const { x, y } = spot(event), cos = Math.cos(angle), sin = Math.sin(angle), dx = x - tail.x, dy = y - tail.y;
            hand = {
                id: event.pointerId, x, y, fromX: x, fromY: y, vx: 0, vy: 0, time: event.timeStamp, gone: 0, path: 0,
                along: clamp(dx * cos + dy * sin, 0, size), side: clamp(dy * cos - dx * sin, -30, 30)
            };
            carried = false;
            plug.setPointerCapture(event.pointerId);
            if (mode !== 'in') { mode = 'held'; shy = false; }
            sound.open();
            wakeUp();
        });
        plug.addEventListener('pointermove', (event) => {
            if (!hand || event.pointerId !== hand.id) return;
            const { x, y } = spot(event), time = Math.max(1, event.timeStamp - hand.time) / 1000;
            hand.vx += ((x - hand.x) / time - hand.vx) * 0.5;
            hand.vy += ((y - hand.y) / time - hand.vy) * 0.5;
            hand.path += Math.hypot(x - hand.x, y - hand.y);
            hand.x = x; hand.y = y; hand.time = event.timeStamp;
            if (Math.hypot(x - hand.fromX, y - hand.fromY) > 5) { carried = true; root.classList.add('carrying'); }
            wakeUp();
        });
        function release(event) {
            if (!hand || event.pointerId !== hand.id) return;
            const fresh = event.timeStamp - hand.time < 90 && event.type === 'pointerup', { vx, vy } = hand;
            hand = null;
            if (event.type === 'pointerup') sound.open();
            root.classList.remove('carrying');
            if (mode === 'held') { shy = false; loose(fresh ? vx : 0, fresh ? vy : 0); thrown = carried ? 0.9 : 0; }
            wakeUp();
        }
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => plug.addEventListener(name, release));
        // A press without a drag, a tap on the box, or Enter sends the plug to where the box is now
        function press() {
            sound.open();
            if (mode === 'going' || (state === 'over' && timer > 0)) return;
            if (still.matches) {
                if (mode === 'in') pullOut();
                else { angle = DOWN; pose(box.x, box.top + DEEP * unit - size); plugIn(); }
            } else if (mode === 'in') {
                if (state === 'thanks') { state = 'caught'; timer = 0.2; }
            } else {
                hand = null;
                const time = clamp(Math.hypot(box.x - tail.x, box.top - tail.y) / 1500, 0.18, 0.42);
                if (state === 'run') go(time, box.x);
                else go(time);
            }
            wakeUp();
        }
        plug.addEventListener('click', (event) => {
            if (carried && event.detail) carried = false;
            else press();
        });
        box.node.addEventListener('click', press);

        new IntersectionObserver((entries) => {
            const now = entries[entries.length - 1];
            visible = now.isIntersecting;
            if (now.intersectionRatio > 0.4 && !bench.classList.contains('in')) {
                bench.classList.add('in');
                if (mode === 'free' && !still.matches) {
                    // Falls out of the full stop the first time it is seen
                    rope.forEach((p, i) => { p.x = base.x; p.y = base.y + i; p.vx = p.vy = 0; });
                    angle = DOWN;
                    pose(base.x, base.y + LINKS);
                    length = 20;
                    body.forEach((p) => { p.vx = 210; p.vy = 0; });
                }
            }
            // Scrolled away in the middle of a round: the box goes back to sleep
            if (!visible && playing()) { state = 'idle'; timer = 0; fuel = 1; if (mode === 'in') { mode = 'free'; contact.classList.remove('powered'); } invite(); }
            wakeUp();
        }, { threshold: [0, 0.45] }).observe(bench);

        function wakeUp() {
            quiet = 0;
            if (still.matches) settle();
            else loop.wake();
        }
        // The resting position, worked out in one go
        function settle() {
            power = 1;
            for (let i = 0; i < 700 && quiet < 0.2; i++) advance(1 / 100);
            draw();
        }

        function fit() {
            measure();
            const now = [W, floor, base.x, base.y, unit].map(Math.round).join();
            if (!W || now === form) return;
            form = now;
            hand = null;
            thrown = reel = spin = 0;
            angle = DOWN;
            const wall = box.wide / 2 + 8;
            box.x = clamp(box.x && playing() ? box.x : W * (W < 700 ? 0.7 : 0.74), wall, W - wall);
            box.top = floor - box.high;
            if (mode !== 'in') { mode = 'free'; pose(base.x, base.y + rest); }
            else pose(box.x, box.top + DEEP * unit - size);
            length = rest;
            all.forEach((p, i) => {
                if (i > 0 && i < LINKS) { p.x = base.x + (tail.x - base.x) * i / LINKS; p.y = base.y + (tail.y - base.y) * i / LINKS; }
                p.vx = p.vy = 0;
            });
            if (mode === 'in' || still.matches) wakeUp();
            else draw();
            if (state === 'idle') invite();
            else say(note.textContent);
        }

        return {
            fit,
            step(dt) {
                if (still.matches) return false;
                const goal = run.done() ? 1 : 0;
                if (power !== goal) { power = goal ? Math.min(1, power + dt / 0.7) : Math.max(0, power - dt / 0.3); quiet = 0; }
                if (!visible) return false;
                const busy = state === 'run' || state === 'caught' || timer > 0 || box.charge % 1 > 0 || fuel < 1 || Math.abs(box.tilt) > 0.002 || power !== goal;
                if (quiet > 0.3 && !busy) return false;
                play(dt);
                const parts = Math.ceil(dt / 0.0085);
                for (let i = 0; i < parts; i++) advance(dt / parts);
                draw();
                return true;
            },
            nudge() {
                if (mode !== 'free' || still.matches) return;
                body.forEach((p) => { p.vx += 330; p.vy -= 190; });
                wakeUp();
            },
            // A sent message plugs the box in, and it stays happy
            thank() {
                state = 'thanks';
                timer = 0;
                fuel = 1;
                say('');
                if (mode === 'in') { box.squash(1); wave(); }
                else if (still.matches) { angle = DOWN; pose(box.x, box.top + DEEP * unit - size); plugIn(); }
                else { hand = null; go(0.5); }
                wakeUp();
            }
        };
    })();

    /* ------------------------------------------------------------------
       Inside a project the photo hangs on the same wire, lit up to the
       place where it is tied. At the end of the page the wire comes back
       with the next project on it, dark until you get there.
    ------------------------------------------------------------------ */
    const hooks = (function () {
        let open = null, lines = [], W = 0, H = 0, last = null, trip = null;
        const sets = new Map($$('.case').map((dialog) => {
            const own = $$('.hang', dialog).map((hang) => {
                const tie = hanger(hang), next = hang.closest('.case-next'), svg = shape('svg', { class: 'case-wire', 'aria-hidden': 'true' });
                hang.prepend(tie.node);
                dialog.prepend(svg);
                return {
                    hang, tie, next, svg, spans: [], home: 0, angle: 0, turn: 0,
                    base: shape('path', { class: 'wire-base' }, svg),
                    live: shape('path', { class: next ? 'wire-live' : 'wire-live on', pathLength: '1' }, svg),
                    pins: shape('path', { class: 'wire-pins' }, svg)
                };
            });
            dialog.addEventListener('scroll', () => loop.wake(), { passive: true });
            dialog.addEventListener('pointermove', brush, { passive: true });
            dialog.addEventListener('pointerleave', () => { last = null; });
            return [dialog, own];
        }));

        // The photo hangs in the middle of its span. More spans go on to both sides of the screen
        function fit() {
            if (!open) return;
            W = open.clientWidth;
            H = open.clientHeight;
            open.style.setProperty('--wide', W + 'px'); // 100vw without the scrollbar
            const frame = open.getBoundingClientRect();
            lines.forEach((line) => {
                line.hang.style.transform = '';
                const box = line.hang.getBoundingClientRect(), drop = line.drop = clamp(H * 0.075, 38, 72);
                line.x = box.left - frame.left + box.width / 2;
                line.top = box.top - frame.top + open.scrollTop;
                line.tall = $('.photo', line.hang).offsetHeight;
                line.reach = box.width / 2;
                line.sag = clamp(H * 0.055, 26, 56);
                line.high = line.top - drop - line.sag;
                line.svg.style.top = line.high + 'px';
                const half = Math.max(box.width * 0.75, W * 0.3), spans = [];
                const span = (from) => ({ from, to: from + half * 2, ripple: 0, pull: 0 });
                for (let from = line.x - half; from > -half * 2; from -= half * 2) spans.unshift(span(from));
                line.home = spans.length - 1;
                for (let from = line.x + half; from < W; from += half * 2) spans.push(span(from));
                line.spans = spans;
                line.tie.fit(drop);
                line.tie.drift(0);
                draw(line);
            });
        }

        function draw(line) {
            const { sag } = line, round = (value) => value.toFixed(1);
            let all = `M${round(line.spans[0].from)} 0`, live = '', pins = '';
            line.spans.forEach((span, i) => {
                const middle = (span.from + span.to) / 2, low = sag + span.ripple;
                if (i === line.home) live = `${all}Q${round((span.from + middle) / 2)} ${round(low)} ${round(middle)} ${round(low)}`;
                all += `Q${round(middle)} ${round(low * 2)} ${round(span.to)} 0`;
                pins += `M${round(span.to - 6)} 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0`;
            });
            line.base.setAttribute('d', all);
            line.live.setAttribute('d', live);
            line.pins.setAttribute('d', pins);
            const lift = line.spans[line.home].ripple;
            line.hang.style.transform = lift || line.angle ? `translate3d(0,${lift.toFixed(2)}px,0) rotate(${line.angle.toFixed(4)}rad)` : '';
        }

        function light(line, on) {
            line.next.classList.toggle('lit', on);
            line.live.classList.toggle('on', on);
        }

        // How a photo hangs in the window right now
        const poseOf = (line) => Object.assign(line.tie.pose(), { x: line.x, y: line.top - line.drop - open.scrollTop, angle: line.angle, turn: line.turn, lit: !line.next || line.next.classList.contains('lit') });
        const visible = (pose) => pose.x + pose.wide / 2 > 0 && pose.x - pose.wide / 2 < W && pose.y + pose.drop + pose.tall > 64 && pose.y + pose.drop < H;

        /* A photo travels from one hook to another: from(), a pose, is the other end. share is 0 there and 1 here */
        function travel(dt) {
            const { line, from, goal, start, lift, carry } = trip, rest = line.top - line.drop - open.scrollTop;
            trip.done = Math.min(1, trip.done + dt / trip.time);
            const share = trip.share = start + (goal - start) * glide(trip.done), there = from();
            const x = there.x + (line.x - there.x) * share, y = there.y + (rest - there.y) * share - lift * Math.sin(Math.PI * share);
            // It trails behind on the way and swings on when it gets there
            const lean = dt ? clamp((x - trip.x) / dt * 0.00008, -0.085, 0.085) : 0;
            trip.x = x;
            line.turn += (-38 * (line.angle - lean) - 3 * line.turn) * dt;
            line.angle += line.turn * dt;
            const scale = line.tie.blend(there, share);
            line.hang.style.transform = `translate3d(${(x - line.x).toFixed(2)}px,${(y - rest).toFixed(2)}px,0) rotate(${line.angle.toFixed(4)}rad) scale(${scale.toFixed(4)})`;
            carry.forEach(([node, dx, dy]) => { node.style.transform = share === 1 ? '' : `translate3d(${(dx * (1 - share)).toFixed(2)}px,${(dy * (1 - share)).toFixed(2)}px,0)`; });
            if (trip.done === 1) land();
        }
        function land() {
            const { line, goal, end } = trip;
            trip = null;
            if (line) {
                line.tie.rest();
                // The wire gives a little under the weight
                if (goal) line.spans[line.home].pull += 190;
                draw(line);
            }
            end(line);
        }
        // Straight to the end of whatever is still under way
        function settle() {
            if (!trip) return;
            trip.done = 1;
            if (trip.line) travel(0);
            else land();
        }
        function depart(plan) {
            trip = Object.assign({ start: 0, goal: 1, done: 0, share: 0, lift: 0, carry: [], end() {} }, plan);
            if (trip.line) { trip.x = trip.from().x; travel(0); }
            loop.wake();
        }

        // Brushing a photo swings it, crossing the wire plucks it
        function brush(event) {
            if (!open || event.pointerType !== 'mouse' || still.matches) return;
            const now = { x: event.clientX, y: event.clientY + open.scrollTop };
            if (last) lines.forEach((line) => {
                if (Math.abs(now.x - line.x) < line.reach && now.y > line.top && now.y < line.top + line.tall) line.turn -= clamp(now.x - last.x, -60, 60) * 0.0016;
                const span = line.spans.find((entry) => now.x >= entry.from && now.x <= entry.to);
                const u = (now.x - span.from) / (span.to - span.from), at = line.high + (line.sag + span.ripple) * 4 * u * (1 - u);
                if ((last.y - at) * (now.y - at) < 0) span.pull += clamp((now.y - last.y) * 9, -260, 260);
            });
            last = now;
            loop.wake();
        }

        return {
            fit,
            // The photo of the next project, while it is in the window
            ahead() {
                const line = lines.find((entry) => entry.next), pose = poseOf(line);
                return visible(pose) ? { pose, nodes: [line.hang, line.svg, $('strong', line.next)] } : null;
            },
            enter(dialog) {
                open = dialog;
                lines = sets.get(dialog);
                last = null;
                lines.forEach((line) => { line.angle = line.turn = 0; if (line.next) light(line, false); });
            },
            // The photo comes from the page behind, and that one stays hidden meanwhile
            arrive(pose, own) {
                const line = lines[0], top = $('.case-top', open);
                if (!visible(pose)) { line.turn = 0.21; line.spans[line.home].pull += 190; return; }
                Object.assign(line, { angle: pose.angle, turn: pose.turn });
                top.classList.toggle('dim', !pose.lit);
                own.style.visibility = 'hidden';
                depart({ line, from: () => pose, time: 0.68, lift: 26, end() { own.style.visibility = ''; } });
                requestAnimationFrame(() => top.classList.remove('dim'));
            },
            // Up from the end of the project before it, together with its wire and its name
            rise({ pose, nodes }, end) {
                const line = lines[0], name = $('h2', open), old = nodes[2].getBoundingClientRect(), now = name.getBoundingClientRect();
                Object.assign(line, { angle: pose.angle, turn: pose.turn });
                nodes.forEach((node) => { node.style.visibility = 'hidden'; });
                depart({
                    line, from: () => pose, time: 0.75,
                    carry: [[line.svg, 0, pose.y - (line.top - line.drop)], [name, old.left - now.left, old.top - now.top]],
                    end() { nodes.forEach((node) => { node.style.visibility = ''; }); end(); }
                });
            },
            // Back to its hook on the page behind, while everything around it fades
            leave(print, end, calm) {
                const dialog = open, line = lines[0], own = $('.hang', print);
                const finish = () => { own.style.visibility = ''; dialog.classList.remove('leaving', 'gone'); $('.case-top', dialog).classList.remove('dim'); open = null; end(); };
                let back = 1;
                // Closed again while it was still on its way in, it turns around
                if (!calm && trip && trip.line && !trip.carry.length) { back = trip.share; trip = null; } else settle();
                if (calm) { finish(); return; }
                const pose = wire.pose(print), flies = visible(pose) && visible(poseOf(line));
                dialog.classList.add('leaving');
                dialog.classList.toggle('gone', !flies);
                if (!flies) { depart({ time: 0.26, end: finish }); return; }
                own.style.visibility = 'hidden';
                $('.case-top', dialog).classList.toggle('dim', !pose.lit);
                depart({ line, from: () => wire.pose(print), start: back, goal: 0, time: 0.56, lift: 26, end() { wire.land(print, line.angle, line.turn); finish(); } });
            },
            settle,
            flying: () => Boolean(trip && trip.line),
            step(dt) {
                if (!open) return false;
                if (trip && !trip.line) { trip.done += dt / trip.time; if (trip.done >= 1) land(); return Boolean(open); }
                if (trip) { travel(dt); if (!open) return false; }
                let busy = Boolean(trip);
                const from = open.scrollTop, end = from > open.scrollHeight - H - 4;
                lines.forEach((line) => {
                    if (trip && trip.line === line) return;
                    if (line.next) light(line, still.matches || end || line.top < from + H * 0.72);
                    if (line.high > from + H + 60 || line.top + line.tall < from - 200) return;
                    let moving = false;
                    for (let i = 0; i < 2; i++) {
                        line.spans.forEach((span) => {
                            span.pull += (-190 * span.ripple - 4.2 * span.pull) * dt / 2;
                            span.ripple += span.pull * dt / 2;
                            if (Math.abs(span.ripple) > 0.08 || Math.abs(span.pull) > 1) moving = true;
                            else span.ripple = span.pull = 0;
                        });
                        line.turn += (-24 * line.angle - 2.2 * line.turn) * dt / 2;
                        line.angle = clamp(line.angle + line.turn * dt / 2, -0.4, 0.4);
                        if (Math.abs(line.angle) > 0.0005 || Math.abs(line.turn) > 0.003) moving = true;
                        else line.angle = line.turn = 0;
                    }
                    if (moving || line.moving) draw(line);
                    line.moving = moving;
                    busy = busy || moving;
                });
                return busy;
            }
        };
    })();

    /* ------------------------------------------------------------------
       Smart Rider, to try out: two switches in one line. The words are the
       switches, and the engine gets current only when both lie flat.
    ------------------------------------------------------------------ */
    const ride = (function () {
        const box = $('.ride'), say = $('.say', box), line = $('.ride-line', box), wheel = $('.wheel', box);
        const RAISED = -0.2, FULL = 8.4; // radians, radians per second
        const WORDS = [['Helmet off', 'Helmet on'], ['Drunk', 'Sober']];
        const levers = $$('.lever', box).map((node, i) => {
            const on = node.getAttribute('aria-checked') === 'true';
            const lever = { node, words: WORDS[i], on, closed: on, angle: on ? 0 : RAISED, turn: 0 };
            node.addEventListener('click', () => flip(lever));
            return lever;
        });
        let speed = 0, angle = 0, charge = 0, running = false;

        // A laced wheel: each spoke leaves the hub at a slant and crosses its neighbours
        let spokes = '';
        for (let i = 0; i < 20; i++) {
            const out = i / 20 * Math.PI * 2, back = out + (i % 2 ? 1.2 : -1.2);
            spokes += `M${(19 * Math.cos(back)).toFixed(1)} ${(19 * Math.sin(back)).toFixed(1)}L${(91 * Math.cos(out)).toFixed(1)} ${(91 * Math.sin(out)).toFixed(1)}`;
        }
        shape('circle', { class: 'tyre', r: '107' }, wheel);
        shape('circle', { class: 'tread', r: '107' }, wheel);
        shape('circle', { class: 'rim', r: '91' }, wheel);
        shape('path', { class: 'spokes', d: spokes }, wheel);
        shape('circle', { class: 'disc', r: '44' }, wheel);
        shape('circle', { class: 'hub', r: '20' }, wheel);
        shape('circle', { class: 'light', r: '8' }, wheel);
        shape('path', { class: 'valve', d: 'M90 0H78' }, wheel);

        function tell() {
            const [helmet, sober] = levers.map((lever) => lever.on), was = running;
            running = levers.every((lever) => lever.closed);
            line.classList.toggle('one', levers[0].closed);
            line.classList.toggle('both', running);
            const reason = helmet ? 'Alcohol on the breath.' : sober ? 'No helmet.' : 'No helmet, and alcohol.';
            say.textContent = running ? 'Helmet on, rider sober. The engine starts.' : `${reason} The engine ${was ? 'stops' : 'stays off'}.`;
            if (running && !was) sound.chord([3, 5]);
            else if (was && !running) sound.chord([3, 1]);
        }
        function flip(lever) {
            sound.open();
            lever.on = !lever.on;
            lever.node.setAttribute('aria-checked', String(lever.on));
            lever.node.firstElementChild.textContent = lever.words[Number(lever.on)];
            if (still.matches) {
                lever.angle = lever.on ? 0 : RAISED;
                lever.closed = lever.on;
                lever.node.style.transform = `rotate(${lever.angle}rad)`;
                tell();
                return;
            }
            if (!lever.on) {
                lever.closed = false;
                lever.turn = -2.4;
                sound.pulled();
                tell();
            }
            loop.wake();
        }
        levers.forEach((lever) => {
            if (lever.angle) lever.node.style.transform = `rotate(${lever.angle}rad)`;
            // A raised word gives a little under the mouse
            lever.node.addEventListener('pointerenter', (event) => {
                if (lever.on || event.pointerType !== 'mouse') return;
                lever.turn += 1.1;
                loop.wake();
            });
        });

        return {
            box,
            fit() {},
            step(dt) {
                if (still.matches) return false;
                let busy = false;
                levers.forEach((lever) => {
                    if (lever.angle === (lever.on ? 0 : RAISED) && !lever.turn) return;
                    busy = true;
                    if (lever.on) {
                        // It falls like a drawbridge and bounces once on the contact
                        lever.turn += 13 * dt;
                        lever.angle += lever.turn * dt;
                        if (lever.angle >= 0) {
                            lever.angle = 0;
                            sound.snap(Math.min(1, lever.turn / 2));
                            if (!lever.closed) { lever.closed = true; tell(); }
                            lever.turn = lever.turn > 0.45 ? lever.turn * -0.28 : 0;
                        }
                    } else {
                        lever.turn += (-150 * (lever.angle - RAISED) - 13 * lever.turn) * dt;
                        lever.angle = Math.min(0, lever.angle + lever.turn * dt);
                        if (Math.abs(lever.angle - RAISED) < 0.0006 && Math.abs(lever.turn) < 0.01) { lever.angle = RAISED; lever.turn = 0; }
                    }
                    lever.node.style.transform = `rotate(${lever.angle.toFixed(4)}rad)`;
                });
                // The current needs a moment to get there, the wheel needs longer to get going
                charge = running ? Math.min(1, charge + dt / 0.5) : 0;
                const goal = charge === 1 ? FULL : 0;
                speed += (goal - speed) * (1 - Math.exp(-dt * (goal ? 0.8 : 1.1)));
                if (!goal && speed < 0.03) speed = 0;
                if (speed) {
                    angle = (angle + speed * dt) % (Math.PI * 2);
                    wheel.style.transform = `rotate(${angle.toFixed(4)}rad)`;
                }
                return busy || running || speed > 0;
            }
        };
    })();

    /* ------------------------------------------------------------------
       ChronoFact, to try out: four records under one seal, checked by the
       rule in its repository. Digests are sorted, each leaf is hashed with
       a 0x00 in front, each pair with a 0x01.
    ------------------------------------------------------------------ */
    const proof = (function () {
        const box = $('.proof');
        // Browsers only hash on secure pages
        if (!window.crypto || !crypto.subtle) { box.remove(); return null; }
        const say = $('.say', box), help = $('.say-do', box), board = $('.proof-board', box), svg = $('.try-wire', board), stamp = $('.seal', board);
        const rows = $$('.records li', box).map((node) => {
            const input = $('input', node);
            return { node, input, output: $('output', node), name: $('span', node).textContent.toLowerCase().split(' ').pop(), first: input.value, sealed: '', good: true };
        });
        const COUNT = ['', 'One', 'Two', 'Three', 'Four'];
        // Six pieces of wire: one per record, then one per pair
        const wires = Array.from({ length: 6 }, () => ({ base: shape('path', { class: 'wire-base' }, svg), live: shape('path', { class: 'wire-live', pathLength: '1' }, svg) }));
        const knots = shape('path', { class: 'wire-pins' }, svg);
        const text = new TextEncoder();
        let turn = 0, broken = false, touched = false;

        const bytes = (...parts) => Uint8Array.from(parts.flatMap((part) => Array.from(part)));
        const sha = async (...parts) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(...parts)));
        const hex = (digest) => Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
        async function seal(digests) {
            const sorted = [...digests].sort((a, b) => (hex(a) < hex(b) ? -1 : 1));
            let level = await Promise.all(sorted.map((digest) => sha([0], digest)));
            while (level.length > 1) {
                const pairs = level.filter((_, i) => i % 2 === 0).map((left, i) => [left, level[i * 2 + 1]]);
                level = await Promise.all(pairs.map(([left, right]) => (right ? sha([1], left, right) : left)));
            }
            return hex(level[0]);
        }

        // Two halves of wax. The crack is already there, you just can't see it yet
        let edge = '';
        for (let i = 0; i <= 72; i++) {
            const a = i / 72 * Math.PI * 2, r = 88 + 2.6 * Math.sin(a * 3 + 1) + 1.8 * Math.sin(a * 5 + 2.4) + 1.2 * Math.sin(a * 9);
            edge += `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
        }
        const CRACK = [[6, -100], [-7, -64], [10, -38], [-6, -8], [9, 20], [-8, 52], [4, 78], [-3, 100]];
        const digits = [-1, 1].map((side, i) => {
            // The halves overlap a little, so no seam shows
            const d = `M${side * 100} -100${CRACK.map(([x, y]) => `L${x - side * 0.7} ${y}`).join('')}L${side * 100} 100Z`;
            const half = shape('g', { class: i ? 'half right' : 'half' }, stamp), clip = shape('clipPath', { id: 'wax-' + i }, stamp);
            shape('path', { d }, clip);
            const wax = shape('g', { 'clip-path': `url(#wax-${i})` }, half);
            shape('path', { class: 'wax', d: edge + 'Z' }, wax);
            shape('circle', { class: 'ring', r: '68' }, wax);
            return [-6, 26].map((y) => shape('text', { class: 'digits', y }, wax));
        });

        async function check() {
            const mine = ++turn;
            const digests = await Promise.all(rows.map((row) => sha(text.encode(row.input.value))));
            const top = await seal(digests);
            if (mine !== turn) return; // another letter has been typed since
            rows.forEach((row, i) => {
                const digest = hex(digests[i]);
                row.sealed = row.sealed || digest;
                row.good = digest === row.sealed;
                row.output.textContent = digest.slice(0, 8);
                row.node.classList.toggle('changed', !row.good);
            });
            digits.forEach((lines) => lines.forEach((node, i) => { node.textContent = top.slice(i * 4, i * 4 + 4); }));
            const changed = rows.filter((row) => !row.good), pair = [0, 1].map((i) => rows[i * 2].good && rows[i * 2 + 1].good);
            wires.forEach((wire, i) => wire.live.classList.toggle('on', i < 4 ? rows[i].good : pair[i - 4]));
            if (broken !== changed.length > 0) {
                broken = !broken;
                if (broken) sound.snap(1);
                else sound.chord([2, 5]);
            }
            box.classList.toggle('broken', broken);
            help.textContent = broken ? 'Put it back' : 'Change one for me';
            const now = changed.length > 1 ? `${COUNT[changed.length]} records changed. The seal is broken.`
                : broken ? `The ${changed[0].name} changed. The seal is broken.`
                    : touched ? 'All letters match again. The seal holds.' : say.textContent;
            if (say.textContent !== now) say.textContent = now;
        }
        box.addEventListener('input', () => { touched = true; sound.open(); check(); });
        help.addEventListener('click', () => {
            touched = true;
            sound.open();
            if (broken) rows.forEach((row) => { row.input.value = row.first; });
            else rows[1].input.value = rows[1].first.replace('1', '7');
            check();
        });
        check();

        return {
            box,
            // Each record's line goes on to its pair, and both pairs to the seal
            fit() {
                const home = board.getBoundingClientRect(), left = (box.closest('.case').getBoundingClientRect().left - home.left - 4).toFixed(1);
                const ends = rows.map((row) => { const r = row.node.getBoundingClientRect(); return { x: r.right - home.left, y: r.bottom - home.top - 1 }; });
                const wax = stamp.getBoundingClientRect(), size = wax.width * 0.44, x = wax.left - home.left + wax.width / 2, y = wax.top - home.top + wax.height / 2;
                const below = y - size > ends[3].y, end = ends[0].x, knot = below ? end + 16 : end + (x - size - end) * 0.46;
                const pairs = [0, 1].map((i) => ({ x: knot, y: (ends[i * 2].y + ends[i * 2 + 1].y) / 2 }));
                const paths = ends.map((from, i) => {
                    const to = pairs[i >> 1], bend = below ? `${knot} ${from.y} ${knot} ${from.y}` : `${(end + knot) / 2} ${from.y} ${(end + knot) / 2} ${to.y}`;
                    return `M${left} ${from.y}H${end}C${bend} ${to.x} ${to.y}`;
                });
                pairs.forEach((from, i) => {
                    // Under the records on a phone, the first pair goes around the second
                    const lane = knot + (i ? 0 : 11), low = ends[3].y + 26;
                    paths.push(below
                        ? `M${from.x} ${from.y}${i ? '' : `C${lane} ${from.y} ${lane} ${from.y} ${lane} ${from.y + 16}`}V${low}C${lane} ${low + (y - low) * 0.6} ${x + size * 1.5} ${y + (i ? 12 : -12)} ${x + size - 3} ${y + (i ? 12 : -12)}`
                        : `M${from.x} ${from.y}C${(from.x + x - size) / 2} ${from.y} ${(from.x + x - size) / 2} ${y} ${x - size} ${y}`);
                });
                wires.forEach((wire, i) => { wire.base.setAttribute('d', paths[i]); wire.live.setAttribute('d', paths[i]); });
                knots.setAttribute('d', pairs.map((at) => `M${at.x - 6} ${at.y}a6 6 0 1 0 12 0a6 6 0 1 0-12 0`).join(''));
            },
            step: () => false
        };
    })();

    /* ------------------------------------------------------------------
       Smart Kitchen, to try out. The wire is the gas reading, newest at
       the kitchen. The rules are the firmware's: more than 600 in three
       checks in a row, a tenth of a second apart, starts the fan until the
       air has been clean for five seconds. A flame runs the pump for five
       seconds and keeps the fan off.
    ------------------------------------------------------------------ */
    const cook = (function () {
        const box = $('.cook'), say = $('.say', box), board = $('.cook-board', box), svg = $('.try-wire', board), kitchen = $('.kitchen', board);
        const [tap, match] = $$('.say-do', box), lcd = $$('.lcd', kitchen), blades = $('.fan', kitchen), flame = $('.flame', kitchen);
        const LIMIT = 600, CLEAN = 376, BEAT = 0.08, KEPT = 420; // counts, counts, seconds per sample, samples
        const clip = shape('rect', { x: '-3000', width: '6000' }, shape('clipPath', { id: 'over-limit' }, svg));
        const mark = shape('path', { class: 'limit' }, svg);
        const calm = shape('path', { class: 'wire-base' }, svg), alarm = shape('path', { class: 'wire-live', 'clip-path': 'url(#over-limit)' }, svg);
        const label = shape('text', { class: 'limit-text' }, svg), bead = shape('circle', { class: 'bead', r: '6' }, svg);
        const past = new Float32Array(KEPT).fill(CLEAN);
        label.textContent = '600';

        let gas = CLEAN, reading = CLEAN, open = false, clock = 0, sampled = 0, checked = 0, newest = 0;
        let spikes = 0, dirty = -9, lit = -9, state = 'safe', fan = 0, turned = 0, heat = 0, left = 0, end = 0, high = 0, tall = 0, pace = 78;

        // Along the wall: 300 counts at the worktop, 600 beside the hood
        const y = (value) => high + tall * (1 - (value - 300) / 435);
        // Slow waves instead of random jumps, so the line breathes
        const drift = (t) => 7 * Math.sin(t * 1.3) + 5 * Math.sin(t * 3.1 + 1) + 2.5 * Math.sin(t * 7.7 + 2);

        function look(now) {
            if (now === state) return;
            const before = state;
            state = now;
            box.classList.toggle('gassed', state === 'gas');
            box.classList.toggle('burning', state === 'fire');
            say.textContent = state === 'fire' ? 'Fire. The pump starts, and the fan is locked off.'
                : state === 'gas' ? 'Too much gas. The fan starts by itself.'
                    : before === 'fire' ? 'The fire is out.'
                        : open ? 'The air is clean. The gas is still open.' : 'The air is clean again.';
            if (state === 'safe') sound.chord([4, 7]);
            else sound.chord(state === 'fire' ? [5, 2, 5, 2] : [2, 4]);
        }
        // Runs ten times a second, like the loop on the Arduino
        function check() {
            if (reading > LIMIT) {
                spikes = Math.min(3, spikes + 1);
                if (spikes === 3) dirty = clock;
            } else spikes = 0;
            const fire = clock - lit < 5, leak = clock - dirty < 5;
            look(fire ? 'fire' : leak ? 'gas' : 'safe');
            const count = String(Math.round(reading));
            const texts = state === 'fire' ? ['! FIRE ALERT !', 'T:31 PUMP:ACTIVE']
                : state === 'gas' ? ['! GAS LEAKAGE !', `G:${count.padEnd(3)} FAN:ACTIVE`]
                    : ['T:31.0C  H:48%', `GAS:${count.padEnd(4)}  [SAFE]`];
            lcd.forEach((node, i) => { if (node.textContent !== texts[i]) node.textContent = texts[i]; });
            if (match.disabled !== fire) match.disabled = fire;
        }

        function draw() {
            const over = reading > LIMIT, shift = clock - sampled, top = y(reading).toFixed(1);
            let d = `M${end} ${top}`;
            if (still.matches) d += `H${left}`; // no running line for people who asked for less motion
            else for (let i = 0; i < KEPT; i++) {
                const x = end - (i * BEAT + shift) * pace;
                d += `L${x.toFixed(1)} ${y(past[(newest - i + KEPT) % KEPT]).toFixed(1)}`;
                if (x < left) break;
            }
            calm.setAttribute('d', d);
            alarm.setAttribute('d', d);
            bead.setAttribute('cx', end);
            bead.setAttribute('cy', top);
            bead.classList.toggle('over', over);
            blades.setAttribute('transform', `rotate(${turned.toFixed(1)} 160 64)`);
            const flicker = still.matches ? 1 : 1 + 0.05 * Math.sin(clock * 17) + 0.04 * Math.sin(clock * 29 + 1);
            flame.setAttribute('transform', `translate(160 258) scale(${(heat * (2 - flicker)).toFixed(3)} ${(heat * flicker).toFixed(3)}) translate(-160 -258)`);
            box.style.setProperty('--fumes', clamp((gas - 420) / 200, 0, 1).toFixed(2));
        }

        function advance(dt) {
            clock += dt;
            const pull = state === 'gas';
            gas += ((open ? 960 : CLEAN) - gas) * (1 - Math.exp(-dt * (open ? 0.24 : 0.3)));
            // The fan only clears the air once it is up to speed
            gas += (300 - gas) * (1 - Math.exp(-dt * fan / 900));
            reading += (gas + drift(clock) - reading) * (1 - Math.exp(-dt * 5));
            while (clock - sampled >= BEAT) { sampled += BEAT; newest = (newest + 1) % KEPT; past[newest] = reading; }
            if (clock - checked >= 0.1) { checked = clock; check(); }
            fan += ((pull ? 900 : 0) - fan) * (1 - Math.exp(-dt * (pull ? 1.1 : 1.4)));
            if (!still.matches) turned = (turned + fan * dt) % 360;
            // The flame leaps up, and the water beats it down
            const burning = clock - lit, goal = burning < 5 ? 1 - Math.max(0, burning - 1.2) / 3.4 : 0;
            heat += (clamp(goal, 0, 1) - heat) * (1 - Math.exp(-dt * 9));
            if (heat < 0.01) heat = 0;
        }

        tap.addEventListener('click', () => {
            sound.open();
            sound.snap(0.5);
            open = !open;
            tap.setAttribute('aria-pressed', String(open));
            tap.textContent = open ? 'Close the gas' : 'Open the gas';
            if (state === 'safe') say.textContent = open ? 'The gas is open. Watch the reading climb.' : 'The gas is closed. The reading falls again.';
            loop.wake();
        });
        match.addEventListener('click', () => {
            sound.open();
            lit = clock;
            check();
            loop.wake();
        });

        return {
            box,
            fit() {
                if (!clock) for (let i = 0; i < 700; i++) advance(0.05); // so there is already a line to see
                const home = board.getBoundingClientRect(), stove = kitchen.getBoundingClientRect();
                left = box.closest('.case').getBoundingClientRect().left - home.left - 20;
                end = Math.round(stove.left - home.left + stove.width * 0.07);
                high = stove.top - home.top;
                tall = stove.height * 0.7;
                pace = clamp((end - left) / 12, 36, 80);
                mark.setAttribute('d', `M${left} ${y(LIMIT)}H${end}`);
                label.setAttribute('x', 0);
                label.setAttribute('y', y(LIMIT) - 10);
                clip.setAttribute('height', y(LIMIT) + 1000);
                clip.setAttribute('y', -1000);
                draw();
            },
            step(dt) {
                advance(dt);
                draw();
                return true;
            }
        };
    })();

    const tries = new Map([['smart-helmet', ride], ['chronofact', proof], ['smart-kitchen', cook]].filter(([, demo]) => demo));
    const watch = new IntersectionObserver((entries) => entries.forEach((entry) => {
        tries.forEach((demo) => { if (demo.box === entry.target) demo.seen = entry.isIntersecting; });
        loop.wake();
    }), { rootMargin: '60px 0px' });
    tries.forEach((demo) => watch.observe(demo.box));


    const loop = (function () {
        let frame = 0, before = 0, behind = true;
        function tick(now) {
            frame = 0;
            const dt = clamp((now - before) / 1000, 0.001, 0.05);
            before = now;
            let busy = page.step(dt);
            const demo = open && tries.get(open.id);
            if (hooks.step(dt)) busy = true;
            if (demo && demo.seen && demo.step(dt)) busy = true;
            // The page behind an open project only moves along when it is told to
            const covered = open && !behind;
            behind = false;
            if (!covered && wire.near()) {
                wire.move(dt);
                // Fixed small steps keep the springs stable on slow screens
                const parts = Math.ceil(dt / 0.009);
                let swinging = false;
                for (let i = 0; i < parts; i++) swinging = wire.step(dt / parts);
                if (swinging) busy = true;
                wire.draw();
            }
            if (!covered && run.step(dt)) busy = true;
            if (!covered && game.step(dt)) busy = true;
            if (late && !hooks.flying()) { late = false; fitAll(false); }
            if (busy && !frame) frame = requestAnimationFrame(tick);
        }
        return {
            // Once more for the page behind the project
            both() { behind = true; loop.wake(); },
            wake() {
                if (frame) return;
                before = performance.now() - 16;
                frame = requestAnimationFrame(tick);
            }
        };
    })();

    function fitCase() { if (open) { hooks.fit(); if (tries.has(open.id)) tries.get(open.id).fit(); } }
    function fitAll(again) { wire.fit(again); run.fit(); skills.fit(); game.fit(); fitCase(); loop.both(); }
    // On phones the address bar comes and goes by itself, and only the height changes: a photo on its way gets there first
    let across = innerWidth, late = false;
    addEventListener('resize', () => {
        if (innerWidth === across && hooks.flying()) { late = true; return; }
        across = innerWidth;
        hooks.settle();
        fitAll(false);
    });
    still.addEventListener('change', () => fitAll(false));
    // The letters are measured, so wait for the typeface, but never for long
    Promise.race([
        document.fonts.load("800 100px 'Plus Jakarta Sans'", 'Arpit Yadav'),
        new Promise((resolve) => setTimeout(resolve, 1500))
    ]).catch(() => {}).then(() => {
        fitAll(false);
        document.fonts.ready.then(() => fitAll(true));
        jump(location.hash, false);
        // Anything below the stage that changes height moves the wire with it
        let tall = 0;
        new ResizeObserver(() => {
            const now = $('main').offsetHeight;
            if (now === tall) return;
            tall = now;
            run.fit();
            game.fit();
        }).observe($('main'));
    });

    /* The statement slides in once */
    const once = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('in');
            once.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -12% 0px' });
    $$('.slide').forEach((node) => once.observe(node));

    /* ------------------------------------------------------------------
       Links inside the page and project details
    ------------------------------------------------------------------ */
    const cases = new Map($$('.case').map((dialog) => [dialog.id, dialog]));
    let open = null, opener = null, leaving = false;

    function jump(hash, smooth) {
        const id = hash.slice(1);
        if (cases.has(id)) { show(id, true); return true; }
        if (wire.isLive() && id === 'work') { wire.goTo(wire.first(), smooth); return true; }
        const node = id && document.getElementById(id);
        if (!node) return false;
        page.to(id === 'top' ? 0 : node.getBoundingClientRect().top + scrollY - (id === 'contact' ? 120 : 0), smooth);
        return true;
    }

    const printOf = (id) => $(`.print[data-project="${id}"]`);
    const linkOf = (id) => $('h3 a', printOf(id));

    // The page behind an open project holds still, also when its scrollbar goes away
    function lock(on) {
        if (on) root.style.setProperty('--bar', innerWidth - root.clientWidth + 'px');
        root.classList.toggle('locked', on);
    }

    // calm: at once, without anything moving
    function show(id, calm) {
        if (open && open.id === id) return;
        hooks.settle();
        film.stop();
        const next = cases.get(id), print = printOf(id), old = open, quiet = calm || still.matches;
        const from = quiet ? null : old ? hooks.ahead() : wire.pose(print);
        if (!old) lock(true);
        open = next;
        page.inside(next);
        next.classList.toggle('onward', Boolean(old));
        next.classList.toggle('calm', Boolean(quiet));
        next.showModal();
        next.scrollTop = 0;
        hooks.enter(next);
        fitCase();
        $('h2', next).focus({ preventScroll: true });
        if (old) {
            // The main page moves along, so closing always comes back to this photo
            opener = linkOf(id);
            wire.showPrint(print, false);
            if (from) hooks.rise(from, () => old.close());
            else old.close();
        } else if (from) hooks.arrive(from, $('.hang', print));
        loop.both();
    }
    function hide(calm) {
        if (!open) return;
        const old = open, back = opener;
        film.stop();
        open = opener = null;
        page.inside(null);
        hooks.leave(printOf(old.id), () => {
            old.close();
            lock(false);
            if (back) back.focus({ preventScroll: true });
        }, calm || still.matches);
        loop.wake();
    }

    /* The film opens over the project, as large as the window allows */
    const film = (function () {
        let screen = null, starter = null;
        return {
            start(button) {
                const dialog = button.closest('.case'), frame = document.createElement('iframe');
                starter = button;
                frame.title = $('h2', dialog).textContent + ' video';
                frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
                frame.src = 'https://www.youtube-nocookie.com/embed/' + button.dataset.video + '?autoplay=1&rel=0';
                screen = document.createElement('div');
                screen.className = 'film';
                screen.append(frame);
                screen.addEventListener('click', (event) => { if (event.detail < 2) film.stop(); });
                dialog.append(screen);
                frame.focus();
            },
            // Taking the frame out of the page is what stops the video
            stop() {
                if (!screen) return false;
                screen.remove();
                screen = null;
                if (open) starter.focus({ preventScroll: true });
                return true;
            }
        };
    })();

    // Opened from the main page, closing is a step back. Opened from a link, there is nothing to go back to
    function leave() {
        if (leaving) return;
        if (history.state === 'project') {
            leaving = true;
            setTimeout(() => { leaving = false; }, 600);
            history.back();
            return;
        }
        history.replaceState(null, '', location.pathname + location.search);
        hide();
    }

    document.addEventListener('click', (event) => {
        const link = event.target.closest('a[href^="#"]');
        if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const hash = link.getAttribute('href');
        if (cases.has(hash.slice(1))) {
            event.preventDefault();
            if (open) history.replaceState(history.state, '', hash);
            else {
                opener = link.tabIndex < 0 ? linkOf(hash.slice(1)) : link;
                // From here on this script knows better than the browser where the main page should be
                history.scrollRestoration = 'manual';
                history.pushState('project', '', hash);
            }
            show(hash.slice(1));
        } else if (jump(hash, true)) {
            event.preventDefault();
            if (link.classList.contains('skip')) { const node = $(hash); node.tabIndex = -1; node.focus({ preventScroll: true }); }
        }
    });
    cases.forEach((dialog) => {
        // With a film open, the first step back closes the film
        const back = () => { if (!film.stop()) leave(); };
        $('.case-close', dialog).addEventListener('click', back);
        dialog.addEventListener('cancel', (event) => { event.preventDefault(); back(); });
        // The browser itself has closed it, for example with the back gesture on a phone
        dialog.addEventListener('close', () => { if (dialog === open && !dialog.open) leave(); });
        const play = $('.case-play', dialog);
        // The second half of a double click on the main page also ends up here
        if (play) play.addEventListener('click', (event) => { if (event.detail < 2) film.start(play); });
        // The name moves up into the bar once the title has scrolled away
        new IntersectionObserver(([entry]) => dialog.classList.toggle('past', !entry.isIntersecting && dialog.scrollTop > 0), { root: dialog, rootMargin: '-64px 0px 0px' }).observe($('h2', dialog));
    });
    addEventListener('popstate', (event) => {
        const id = location.hash.slice(1);
        leaving = false;
        // Some browsers have already slid the page along with the finger
        if (cases.has(id)) { opener = opener || linkOf(id); show(id, event.hasUAVisualTransition); }
        else hide(event.hasUAVisualTransition);
    });
    // After a reload, or on the way back from another site, the browser finds the place again
    addEventListener('pagehide', () => { history.scrollRestoration = 'auto'; });
    // Left and right step along the wire
    addEventListener('keydown', (event) => {
        const way = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!way || open || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea')) return;
        if (wire.stride(way)) event.preventDefault();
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
            if (now > done) game.nudge();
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
                game.thank();
                status.textContent = 'Sent. I’ll reply by email.';
            } catch (error) {
                status.textContent = 'The message didn’t send. Please try again, or message me on LinkedIn.';
            } finally {
                submit.disabled = false;
            }
        });
    })();
})();
