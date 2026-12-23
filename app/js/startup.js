// Last script: load the pictures and the notes folder, then lift the opening screen.
Promise.race([
  Promise.all([
    startImages().then(startNotes).catch(console.error),
    document.fonts.ready,
    new Promise(r => setTimeout(r, Math.max(0, 1500 - performance.now()))),
  ]),
  new Promise(r => setTimeout(r, 4000)),
]).then(closeSplash);
