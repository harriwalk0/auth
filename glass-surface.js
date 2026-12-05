/**
 * GlassSurface — Physics & Optical Liquid Glass Component (React Bits specification)
 * 
 * Provides authentic Apple visionOS / iOS 18 style glass surface with:
 * - Dynamic SVG displacement mapping (<feImage> data URI)
 * - Chromatic aberration (RGB channel separation via feDisplacementMap & feColorMatrix)
 * - Specular bevel & multi-layer inset highlights
 * - High-performance ResizeObserver tracking
 * - Graceful fallback for non-Chromium engines (Safari / Firefox blur & glass refraction)
 * 
 * @example
 * // Basic usage
 * applyGlassSurface(element, {
 *   borderRadius: 24
 * });
 * 
 * // Custom displacement effects
 * applyGlassSurface(element, {
 *   displace: 0,
 *   distortionScale: -150,
 *   redOffset: -30,
 *   greenOffset: 15,
 *   blueOffset: 25,
 *   brightness: 60,
 *   opacity: 0.8,
 *   mixBlendMode: "screen",
 *   borderRadius: 24
 * });
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    const GlassModule = factory();
    root.GlassSurface = GlassModule.GlassSurface;
    root.applyGlassSurface = GlassModule.applyGlassSurface;
    root.removeGlassSurface = GlassModule.removeGlassSurface;
    root.createGlassSurface = GlassModule.createGlassSurface;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  let _idCounter = 0;
  function getUniqueId() {
    return 'gs-' + Math.random().toString(36).substring(2, 8) + '-' + (++_idCounter);
  }

  function supportsSVGFilters() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    const isWebkit = /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
    const isFirefox = /Firefox/.test(navigator.userAgent);
    if (isWebkit || isFirefox) return false;

    const div = document.createElement('div');
    div.style.backdropFilter = 'url(#test-gs-filter)';
    return div.style.backdropFilter !== '';
  }

  function supportsBackdropFilter() {
    if (typeof window === 'undefined' || typeof CSS === 'undefined') return false;
    return CSS.supports && CSS.supports('backdrop-filter', 'blur(10px)');
  }

  function generateDisplacementMapSvg(options) {
    const actualWidth = Math.max(1, Math.round(options.width || 400));
    const actualHeight = Math.max(1, Math.round(options.height || 200));
    const edgeSize = Math.max(1, Math.min(actualWidth, actualHeight) * ((options.borderWidth || 0.07) * 0.5));
    const r = Math.max(0, options.borderRadius !== undefined ? options.borderRadius : 24);
    const innerR = Math.max(0, r - edgeSize);
    const brightness = options.brightness !== undefined ? options.brightness : 60;
    const opacity = options.opacity !== undefined ? options.opacity : 0.8;
    const blur = options.blur !== undefined ? options.blur : 11;
    const mixBlendMode = options.mixBlendMode || 'screen';

    const redGradId = options.redGradId;
    const blueGradId = options.blueGradId;

    const svgContent = [
      `<svg viewBox="0 0 ${actualWidth} ${actualHeight}" xmlns="http://www.w3.org/2000/svg">`,
      `  <defs>`,
      `    <linearGradient id="${redGradId}" x1="100%" y1="0%" x2="0%" y2="0%">`,
      `      <stop offset="0%" stop-color="#0000"/>`,
      `      <stop offset="100%" stop-color="red"/>`,
      `    </linearGradient>`,
      `    <linearGradient id="${blueGradId}" x1="0%" y1="0%" x2="0%" y2="100%">`,
      `      <stop offset="0%" stop-color="#0000"/>`,
      `      <stop offset="100%" stop-color="blue"/>`,
      `    </linearGradient>`,
      `  </defs>`,
      `  <rect x="0" y="0" width="${actualWidth}" height="${actualHeight}" fill="black"></rect>`,
      `  <rect x="0" y="0" width="${actualWidth}" height="${actualHeight}" rx="${r}" fill="url(#${redGradId})" />`,
      `  <rect x="0" y="0" width="${actualWidth}" height="${actualHeight}" rx="${r}" fill="url(#${blueGradId})" style="mix-blend-mode: ${mixBlendMode}" />`,
      `  <rect x="${edgeSize}" y="${edgeSize}" width="${Math.max(0, actualWidth - edgeSize * 2)}" height="${Math.max(0, actualHeight - edgeSize * 2)}" rx="${innerR}" fill="hsl(0 0% ${brightness}% / ${opacity})" style="filter:blur(${blur}px)" />`,
      `</svg>`
    ].join('\n');

    return 'data:image/svg+xml,' + encodeURIComponent(svgContent);
  }

  class GlassSurfaceInstance {
    constructor(element, options = {}) {
      if (!element) throw new Error('GlassSurface: element is required');
      this.element = element;
      this.options = { ...options };
      this.uid = getUniqueId();
      this.filterId = 'glass-filter-' + this.uid;
      this.redGradId = 'red-grad-' + this.uid;
      this.blueGradId = 'blue-grad-' + this.uid;

      this.svgSupported = supportsSVGFilters();
      this.backdropSupported = supportsBackdropFilter();

      this.init();
    }

    init() {
      // Create SVG Filter Container if SVG filters are supported
      if (this.svgSupported) {
        this.createSvgFilter();
      }

      this.applyStyles();

      // Setup ResizeObserver to recompute displacement map when dimensions change
      if (typeof ResizeObserver !== 'undefined' && this.svgSupported) {
        this.resizeObserver = new ResizeObserver(() => {
          this.updateDisplacementMap();
        });
        this.resizeObserver.observe(this.element);
      }
    }

    createSvgFilter() {
      this.svgDefs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      this.svgDefs.setAttribute('class', 'glass-surface-svg-defs');
      this.svgDefs.style.position = 'absolute';
      this.svgDefs.style.width = '0';
      this.svgDefs.style.height = '0';
      this.svgDefs.style.opacity = '0';
      this.svgDefs.style.pointerEvents = 'none';
      this.svgDefs.style.zIndex = '-9999';

      const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
      filter.setAttribute('id', this.filterId);
      filter.setAttribute('color-interpolation-filters', 'sRGB');
      filter.setAttribute('x', '0%');
      filter.setAttribute('y', '0%');
      filter.setAttribute('width', '100%');
      filter.setAttribute('height', '100%');

      // 1. feImage (Displacement map texture)
      this.feImage = document.createElementNS('http://www.w3.org/2000/svg', 'feImage');
      this.feImage.setAttribute('x', '0');
      this.feImage.setAttribute('y', '0');
      this.feImage.setAttribute('width', '100%');
      this.feImage.setAttribute('height', '100%');
      this.feImage.setAttribute('preserveAspectRatio', 'none');
      this.feImage.setAttribute('result', 'map');

      // 2. Red channel displacement & isolate
      this.feRedDisplace = document.createElementNS('http://www.w3.org/2000/svg', 'feDisplacementMap');
      this.feRedDisplace.setAttribute('in', 'SourceGraphic');
      this.feRedDisplace.setAttribute('in2', 'map');
      this.feRedDisplace.setAttribute('result', 'dispRed');

      const feRedColor = document.createElementNS('http://www.w3.org/2000/svg', 'feColorMatrix');
      feRedColor.setAttribute('in', 'dispRed');
      feRedColor.setAttribute('type', 'matrix');
      feRedColor.setAttribute('values', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0');
      feRedColor.setAttribute('result', 'red');

      // 3. Green channel displacement & isolate
      this.feGreenDisplace = document.createElementNS('http://www.w3.org/2000/svg', 'feDisplacementMap');
      this.feGreenDisplace.setAttribute('in', 'SourceGraphic');
      this.feGreenDisplace.setAttribute('in2', 'map');
      this.feGreenDisplace.setAttribute('result', 'dispGreen');

      const feGreenColor = document.createElementNS('http://www.w3.org/2000/svg', 'feColorMatrix');
      feGreenColor.setAttribute('in', 'dispGreen');
      feGreenColor.setAttribute('type', 'matrix');
      feGreenColor.setAttribute('values', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0');
      feGreenColor.setAttribute('result', 'green');

      // 4. Blue channel displacement & isolate
      this.feBlueDisplace = document.createElementNS('http://www.w3.org/2000/svg', 'feDisplacementMap');
      this.feBlueDisplace.setAttribute('in', 'SourceGraphic');
      this.feBlueDisplace.setAttribute('in2', 'map');
      this.feBlueDisplace.setAttribute('result', 'dispBlue');

      const feBlueColor = document.createElementNS('http://www.w3.org/2000/svg', 'feColorMatrix');
      feBlueColor.setAttribute('in', 'dispBlue');
      feBlueColor.setAttribute('type', 'matrix');
      feBlueColor.setAttribute('values', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0');
      feBlueColor.setAttribute('result', 'blue');

      // 5. Screen blend modes to recombine RGB
      const feBlendRG = document.createElementNS('http://www.w3.org/2000/svg', 'feBlend');
      feBlendRG.setAttribute('in', 'red');
      feBlendRG.setAttribute('in2', 'green');
      feBlendRG.setAttribute('mode', 'screen');
      feBlendRG.setAttribute('result', 'rg');

      const feBlendRGB = document.createElementNS('http://www.w3.org/2000/svg', 'feBlend');
      feBlendRGB.setAttribute('in', 'rg');
      feBlendRGB.setAttribute('in2', 'blue');
      feBlendRGB.setAttribute('mode', 'screen');
      feBlendRGB.setAttribute('result', 'output');

      // 6. Refraction gaussian blur
      this.feBlur = document.createElementNS('http://www.w3.org/2000/svg', 'feGaussianBlur');
      this.feBlur.setAttribute('in', 'output');
      this.feBlur.setAttribute('stdDeviation', String(this.options.displace !== undefined ? this.options.displace : 0.7));

      filter.appendChild(this.feImage);
      filter.appendChild(this.feRedDisplace);
      filter.appendChild(feRedColor);
      filter.appendChild(this.feGreenDisplace);
      filter.appendChild(feGreenColor);
      filter.appendChild(this.feBlueDisplace);
      filter.appendChild(feBlueColor);
      filter.appendChild(feBlendRG);
      filter.appendChild(feBlendRGB);
      filter.appendChild(this.feBlur);

      defs.appendChild(filter);
      this.svgDefs.appendChild(defs);
      document.body.appendChild(this.svgDefs);

      this.updateDisplacementMap();
    }

    updateDisplacementMap() {
      if (!this.feImage || !this.element) return;
      const rect = this.element.getBoundingClientRect();
      const w = rect.width || this.options.width || 400;
      const h = rect.height || this.options.height || 200;

      const dataUri = generateDisplacementMapSvg({
        ...this.options,
        width: w,
        height: h,
        redGradId: this.redGradId,
        blueGradId: this.blueGradId
      });

      this.feImage.setAttribute('href', dataUri);

      const distortionScale = this.options.distortionScale !== undefined ? this.options.distortionScale : -150;
      const redOffset = this.options.redOffset !== undefined ? this.options.redOffset : -30;
      const greenOffset = this.options.greenOffset !== undefined ? this.options.greenOffset : 15;
      const blueOffset = this.options.blueOffset !== undefined ? this.options.blueOffset : 25;
      const xChannel = this.options.xChannel || 'R';
      const yChannel = this.options.yChannel || 'G';

      if (this.feRedDisplace) {
        this.feRedDisplace.setAttribute('scale', String(distortionScale + redOffset));
        this.feRedDisplace.setAttribute('xChannelSelector', xChannel);
        this.feRedDisplace.setAttribute('yChannelSelector', yChannel);
      }
      if (this.feGreenDisplace) {
        this.feGreenDisplace.setAttribute('scale', String(distortionScale + greenOffset));
        this.feGreenDisplace.setAttribute('xChannelSelector', xChannel);
        this.feGreenDisplace.setAttribute('yChannelSelector', yChannel);
      }
      if (this.feBlueDisplace) {
        this.feBlueDisplace.setAttribute('scale', String(distortionScale + blueOffset));
        this.feBlueDisplace.setAttribute('xChannelSelector', xChannel);
        this.feBlueDisplace.setAttribute('yChannelSelector', yChannel);
      }
      if (this.feBlur) {
        this.feBlur.setAttribute('stdDeviation', String(this.options.displace !== undefined ? this.options.displace : 0.7));
      }
    }

    applyStyles() {
      const el = this.element;
      const opt = this.options;
      const r = opt.borderRadius !== undefined ? opt.borderRadius : 24;
      const saturation = opt.saturation !== undefined ? opt.saturation : 1.8;
      const bgOpacity = opt.backgroundOpacity !== undefined ? opt.backgroundOpacity : 0.05;

      el.classList.add('glass-surface');
      el.style.borderRadius = typeof r === 'number' ? `${r}px` : r;

      if (this.svgSupported) {
        // True optical refraction via SVG filter pipeline
        el.style.background = `rgba(255, 255, 255, ${bgOpacity})`;
        el.style.backdropFilter = `url(#${this.filterId}) saturate(${saturation})`;
        el.style.webkitBackdropFilter = `url(#${this.filterId}) saturate(${saturation})`;
        el.style.border = '1px solid rgba(255, 255, 255, 0.35)';
        el.style.boxShadow = [
          '0 0 2px 1px color-mix(in oklch, white, transparent 65%) inset',
          '0 0 10px 4px color-mix(in oklch, white, transparent 85%) inset',
          '0px 4px 16px rgba(17, 17, 26, 0.20)',
          '0px 8px 24px rgba(17, 17, 26, 0.20)',
          '0px 16px 56px rgba(17, 17, 26, 0.20)',
          '0px 4px 16px rgba(17, 17, 26, 0.08) inset',
          '0px 8px 24px rgba(17, 17, 26, 0.08) inset',
          '0px 16px 56px rgba(17, 17, 26, 0.08) inset'
        ].join(', ');
      } else {
        // High-end visionOS ice glass fallback
        el.style.background = 'linear-gradient(135deg, rgba(255, 255, 255, 0.20) 0%, rgba(255, 255, 255, 0.06) 50%, rgba(255, 255, 255, 0.12) 100%)';
        el.style.backdropFilter = `blur(${opt.blur || 28}px) saturate(${saturation * 100}%) brightness(110%)`;
        el.style.webkitBackdropFilter = `blur(${opt.blur || 28}px) saturate(${saturation * 100}%) brightness(110%)`;
        el.style.border = '1.5px solid rgba(255, 255, 255, 0.40)';
        el.style.boxShadow = [
          'inset 0 1.5px 1.5px 0 rgba(255, 255, 255, 0.75)',
          'inset 0 -1px 2px 0 rgba(255, 255, 255, 0.25)',
          'inset 0 0 25px 0 rgba(255, 255, 255, 0.10)',
          '0 24px 60px -12px rgba(0, 0, 0, 0.45)',
          '0 0 0 1px rgba(255, 255, 255, 0.15)'
        ].join(', ');
      }
    }

    update(newOptions = {}) {
      this.options = { ...this.options, ...newOptions };
      this.updateDisplacementMap();
      this.applyStyles();
    }

    destroy() {
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }
      if (this.svgDefs && this.svgDefs.parentNode) {
        this.svgDefs.parentNode.removeChild(this.svgDefs);
        this.svgDefs = null;
      }
      if (this.element) {
        this.element.classList.remove('glass-surface');
        this.element.style.backdropFilter = '';
        this.element.style.webkitBackdropFilter = '';
        this.element.style.background = '';
        this.element.style.boxShadow = '';
        this.element.style.border = '';
        delete this.element._glassSurfaceInstance;
      }
    }
  }

  function applyGlassSurface(element, options = {}) {
    if (!element) return null;
    if (element._glassSurfaceInstance) {
      element._glassSurfaceInstance.update(options);
      return element._glassSurfaceInstance;
    }
    const instance = new GlassSurfaceInstance(element, options);
    element._glassSurfaceInstance = instance;
    return instance;
  }

  function removeGlassSurface(element) {
    if (element && element._glassSurfaceInstance) {
      element._glassSurfaceInstance.destroy();
    }
  }

  function createGlassSurface(options = {}) {
    const div = document.createElement('div');
    if (options.className) div.className = options.className;
    if (options.width) div.style.width = typeof options.width === 'number' ? `${options.width}px` : options.width;
    if (options.height) div.style.height = typeof options.height === 'number' ? `${options.height}px` : options.height;
    applyGlassSurface(div, options);
    return div;
  }

  return {
    GlassSurface: GlassSurfaceInstance,
    applyGlassSurface,
    removeGlassSurface,
    createGlassSurface
  };
});
