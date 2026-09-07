/**
 * forest.js — Particle, leaf and petal randomisation for the cinematic forest background.
 */

function rand(min, max) {
  return min + Math.random() * (max - min);
}

var LEAF_COLORS = [
  [100, 140, 40],
  [120, 160, 50],
  [154, 120, 60],
  [180, 130, 70],
  [140, 100, 50],
  [200, 140, 90],
];

function randomiseParticles(container) {
  var spans = container.getElementsByTagName('span');
  for (var i = 0; i < spans.length; i++) {
    var el = spans[i];
    el.style.setProperty('--size',    rand(2, 6)     + 'px');
    el.style.setProperty('--dur',     rand(14, 36)   + 's');
    el.style.setProperty('--delay',   '-' + rand(0, 34) + 's');
    el.style.setProperty('--drift',   rand(-60, 60)  + 'px');
    el.style.setProperty('--opacity', '' + rand(0.4, 0.85));
  }
}

function randomiseLeaves(container) {
  var leaves = container.getElementsByTagName('i');
  for (var i = 0; i < leaves.length; i++) {
    var el = leaves[i];
    var col = LEAF_COLORS[Math.floor(rand(0, LEAF_COLORS.length))];
    el.style.setProperty('--leaf-w',       rand(8, 18)    + 'px');
    el.style.setProperty('--leaf-h',       rand(12, 24)   + 'px');
    el.style.setProperty('--leaf-dur',     rand(18, 42)   + 's');
    el.style.setProperty('--leaf-delay',   '-' + rand(0, 40) + 's');
    el.style.setProperty('--leaf-drift',   (rand(0,1) > 0.5 ? '' : '-') + rand(50, 160) + 'px');
    el.style.setProperty('--leaf-rot',     rand(180, 540) + 'deg');
    el.style.setProperty('--leaf-opacity', '' + rand(0.35, 0.70));
    el.style.setProperty('--leaf-r',       '' + col[0]);
    el.style.setProperty('--leaf-g',       '' + col[1]);
    el.style.setProperty('--leaf-b',       '' + col[2]);
  }
}

function randomisePetals(container) {
  var spans = container.getElementsByTagName('span');
  for (var i = 0; i < spans.length; i++) {
    var el = spans[i];
    el.style.setProperty('--size',          rand(6, 14)    + 'px');
    el.style.setProperty('--dur',           rand(22, 50)   + 's');
    el.style.setProperty('--delay',         '-' + rand(0, 46) + 's');
    el.style.setProperty('--drift',         (rand(0,1) > 0.5 ? '' : '-') + rand(40, 130) + 'px');
    el.style.setProperty('--leaf-rot',      rand(90, 360)  + 'deg');
    el.style.setProperty('--petal-opacity', '' + rand(0.30, 0.60));
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', function () {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var particleContainer = document.querySelector('.forest-particles');
    if (particleContainer) randomiseParticles(particleContainer);

    var leafContainer = document.querySelector('.forest-leaves');
    if (leafContainer) randomiseLeaves(leafContainer);

    var petalContainer = document.querySelector('.forest-petals');
    if (petalContainer) randomisePetals(petalContainer);
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { rand: rand, randomiseParticles: randomiseParticles, randomiseLeaves: randomiseLeaves, randomisePetals: randomisePetals };
}
