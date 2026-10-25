// GPU boundary for the real engine boot test. This does not validate WebGL rendering.
export * from '../dist/doom/vendor/three.module.js';
export class WebGLRenderer{
 constructor(){this.domElement=globalThis.document.createElement('canvas');this.shadowMap={};this.autoClear=true;this.calls=0}
 setPixelRatio(){}setSize(){}setClearColor(){}setViewport(){}setScissor(){}setScissorTest(){}clear(){}clearDepth(){}initTexture(){}compile(){}render(){this.calls++}getCurrentViewport(v){return v.set(0,0,1200,800)}
}
