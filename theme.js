/* Runs before first paint: refuses to show inside another site's frame, then restores the saved theme. */
(function () {
    if (window.top !== window.self) {
        document.documentElement.hidden = true;
        return;
    }
    try {
        if (localStorage.getItem('theme') === 'dark') document.documentElement.dataset.theme = 'dark';
    } catch (error) { /* storage blocked: keep the default */ }
})();
