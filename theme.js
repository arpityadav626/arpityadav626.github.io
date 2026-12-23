/* Runs before first paint: refuses to show inside another site's frame, restores the saved theme,
   finds out if scrollbars take up room, and holds back the first screen until the wire is ready to carry it. */
(function () {
    const root = document.documentElement;
    if (window.top !== window.self) {
        root.hidden = true;
        return;
    }
    try {
        if (localStorage.getItem('theme') === 'dark') root.dataset.theme = 'dark';
    } catch (error) { /* storage blocked: keep the default */ }
    // On Windows and Linux they do, and there they are drawn as a thin piece of wire (.bars in style.css)
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;width:50px;height:50px;overflow:scroll';
    root.append(probe);
    root.classList.toggle('bars', probe.offsetWidth > probe.clientWidth);
    probe.remove();
    root.classList.add('wait');
    setTimeout(() => root.classList.remove('wait'), 2500);
})();
