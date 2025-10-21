import { hasTouch, isBrowserFirefox, isIOS } from "@web/core/browser/feature_detection";
import { closestScrollableX, closestScrollableY } from "@web/core/utils/scrolling";
import { setRecurringAnimationFrame, throttleForAnimation } from "@web/core/utils/timing";
import { globalAttributeManager, setStyleFromEntries } from "./draggable_utils";

/**
 * @typedef {{
 *  direction?: "horizontal" | "vertical" | "both";
 *  speed?: number;
 *  threshold?: number;
 * }} AutoScrollOptions
 *
 * @typedef {{
 *  color?: string;
 *  label?: string;
 *  once?: boolean;
 * }} DebugItemOptions
 *
 * @typedef {OwlRef | HTMLElement} ElementRef
 *
 * @typedef {{
 *  cleanups: (() => any)[];
 *  container?: HTMLElement | null;
 *  element: HTMLElement;
 *  group?: HTMLElement;
 *  placeHolder?: HTMLElement;
 *  pointer: PointerInfo;
 *  scrollParents?: [HTMLElement, HTMLElement];
 *  timeout: number;
 * }} DraggableCurrentSequence
 *
 * @typedef {CustomEvent<unknown>} DraggableHookEvent
 *
 * @typedef {(event: DraggableHookEvent) => any} DraggableHookHandler
 *
 * @typedef {{
 *  canDrag: (this: Draggable, target: HTMLElement) => boolean;
 *  canDrop: (this: Draggable, target: HTMLElement) => boolean;
 *  onDrag: (this: Draggable, event: DraggableHookEvent) => any;
 *  onDragEnd: (this: Draggable, event: DraggableHookEvent) => any;
 *  onDragStart: (this: Draggable, event: DraggableHookEvent) => any;
 *  onDrop: (this: Draggable, event: DraggableHookEvent) => any;
 *  onSequenceEnd: (this: Draggable, event: DraggableHookEvent) => any;
 *  onSequenceStart: (this: Draggable, event: DraggableHookEvent) => any;
 * }} DraggableHooks
 *
 * @typedef {{
 *  destroy: (destroyDraggable: () => any) => any;
 *  update: (updateDraggable: () => any) => any;
 *  wrapState?: <T>(state: T) => T;
 * }} DraggableLifeCycleHooks
 *
 * @typedef {{
 *  dragging: boolean;
 * }} DraggableState
 *
 * @typedef {DraggableHooks & {
 *  autoScroll?: AutoScrollOptions;
 *  container?: string | ElementRef;
 *  cursor?: string;
 *  debug?: boolean;
 *  delay?: number;
 *  elements: string | Iterable<ElementRef>;
 *  followCursor?: boolean;
 *  groups?: string | Iterable<ElementRef>;
 *  handle?: string;
 *  optimistic?: boolean;
 *  placeHolder?: boolean;
 *  tolerance?: number;
 *  touchDelay?: number;
 * }} DraggableParameters
 *
 * @typedef {ReturnType<import("@odoo/owl").useRef>} OwlRef
 *
 * @typedef {{
 *  id: number;
 *  startX: number;
 *  startY: number;
 *  type: "mouse" | "pen" | "touch";
 *  x: number;
 *  y: number;
 * }} PointerInfo
 *
 * @typedef {[x: number, y: number, width: number, height: number]} SimpleRect
 */

/**
 * @param {...keyof GLOBAL_EVENT_HANDLERS} eventTypes
 */
function addGlobalEvent(...eventTypes) {
    for (const eventType of eventTypes) {
        const [handler, options] = GLOBAL_EVENT_HANDLERS[eventType];
        for (const view of observedViews) {
            view.addEventListener(eventType, handler, options);
        }
    }
}

function attachDebugCanvas() {
    if (__debugCanvas__) {
        return;
    }

    function drawItems() {
        if (!__debugCanvas__) {
            return;
        }

        if (__debugCanvas__.ITEMS.length && !__debugCanvas__.SHEET) {
            const styleSheets = window.top.document.styleSheets;
            const sheet = styleSheets[styleSheets.length - 1];
            __debugCanvas__.RULE_INDEX = sheet.insertRule(
                `* { cursor: crosshair !important; }`,
                sheet.cssRules.length
            );
            __debugCanvas__.SHEET = sheet;
        }
        const ctx = __debugCanvas__.getContext("2d");
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        for (let i = 0; i < __debugCanvas__.ITEMS.length; i++) {
            const [type, ...args] = __debugCanvas__.ITEMS[i];
            const options =
                Object.prototype.toString.call(args.at(-1)) === "[object Object]"
                    ? args.pop()
                    : null;
            const strokeStyle = ctx.strokeStyle;
            const fillStyle = ctx.fillStyle;
            let label = options?.label;
            if (options?.color) {
                ctx.fillStyle = options.color;
                ctx.strokeStyle = options.color;
            }
            switch (type) {
                case "circle": {
                    const [x, y, radius, angle] = args;
                    // Center dot
                    ctx.beginPath();
                    ctx.arc(x, y, 3, 0, 2 * Math.PI);
                    ctx.fill();
                    // Outer circle
                    ctx.beginPath();
                    ctx.arc(x, y, radius, 0, angle);
                    ctx.lineWidth = 2;
                    ctx.setLineDash([]);
                    ctx.stroke();
                    // Label
                    ctx.lineWidth = 1;
                    ctx.font = "16px sans-serif";
                    label ||= `X: ${Math.floor(x)}, Y: ${Math.floor(y)}`;
                    const metrics = ctx.measureText(label);
                    const textHeight =
                        metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
                    ctx.fillText(label, x + radius, y + radius + textHeight);
                    break;
                }
                case "path": {
                    const [coordinates] = args;
                    ctx.beginPath();
                    ctx.lineWidth = 2;
                    ctx.setLineDash([3, 6]);
                    if (coordinates.length > 2) {
                        ctx.moveTo(coordinates[0], coordinates[1]);
                        for (let j = 2; j < coordinates.length; j += 2) {
                            ctx.lineTo(coordinates[j], coordinates[j + 1]);
                        }
                        ctx.stroke();
                    }
                    break;
                }
                case "rect": {
                    const [x, y, w, h] = args;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([3, 3]);
                    ctx.strokeRect(x, y, w, h);
                    if (label) {
                        ctx.lineWidth = 1;
                        ctx.font = "16px sans-serif";
                        const metrics = ctx.measureText(label);
                        const textHeight =
                            metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
                        ctx.fillText(label, x + 5, y + textHeight + 5);
                    }
                    break;
                }
            }
            if (options?.once) {
                __debugCanvas__.ITEMS.splice(i--, 1);
            }
            ctx.strokeStyle = strokeStyle;
            ctx.fillStyle = fillStyle;
        }

        __debugCanvas__.HANDLE = requestAnimationFrame(drawItems);
    }

    /**
     * @param {Event & { currentTarget: Window }} ev
     */
    function onWindowResize({ currentTarget }) {
        if (__debugCanvas__) {
            __debugCanvas__.width = currentTarget.innerWidth;
            __debugCanvas__.height = currentTarget.innerHeight;
        } else {
            currentTarget.removeEventListener("resize", onWindowResize);
        }
    }

    const view = window.top;
    const canvas = document.createElement("canvas");
    Object.assign(canvas.style, {
        width: "100vw",
        height: "100vh",
        pointerEvents: "none",
        position: "fixed",
        top: 0,
        left: 0,
        zIndex: 2 ** 31 - 1,
    });
    canvas.width = view.innerWidth;
    canvas.height = view.innerHeight;
    view.addEventListener("resize", onWindowResize);
    view.document.body.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "red";
    ctx.strokeStyle = "red";

    __debugCanvas__ = canvas;
    __debugCanvas__.ITEMS = [];
    __debugCanvas__.HANDLE = requestAnimationFrame(drawItems);
}

/**
 * @param {HTMLElement} target
 * @param {string | Iterable<ElementRef>} spec
 */
function getClosestElement(target, spec) {
    if (!spec) {
        return null;
    }
    if (typeof spec === "string") {
        return target.closest(spec);
    }
    for (const refOrEl of spec) {
        const el = getRefElement(refOrEl);
        if (el?.contains(target)) {
            return el;
        }
    }
    return null;
}

/**
 * @param {HTMLElement} element
 * @param {{ trimBorder?: boolean, trimPadding?: boolean }} [options]
 * @returns {SimpleRect | null}
 */
function getRect(element, options) {
    if (!element) {
        return null;
    }
    const domRect = element.getBoundingClientRect();
    const rect = [domRect.x, domRect.y, domRect.width, domRect.height];
    let style;
    if (options?.trimBorder) {
        style = getComputedStyle(element);
        const bLeft = pixelValueToNumber(style.getPropertyValue("border-left"));
        const bRight = pixelValueToNumber(style.getPropertyValue("border-right"));
        const bTop = pixelValueToNumber(style.getPropertyValue("border-top"));
        const bBottom = pixelValueToNumber(style.getPropertyValue("border-bottom"));
        rect[RECT_X] += bLeft;
        rect[RECT_Y] += bTop;
        rect[RECT_W] -= bLeft + bRight;
        rect[RECT_H] -= bTop + bBottom;
    }
    if (options?.trimPadding) {
        style ||= getComputedStyle(element);
        const pLeft = pixelValueToNumber(style.getPropertyValue("padding-left"));
        const pRight = pixelValueToNumber(style.getPropertyValue("padding-right"));
        const pTop = pixelValueToNumber(style.getPropertyValue("padding-top"));
        const pBottom = pixelValueToNumber(style.getPropertyValue("padding-bottom"));
        rect[RECT_X] += pLeft;
        rect[RECT_Y] += pTop;
        rect[RECT_W] -= pLeft + pRight;
        rect[RECT_H] -= pTop + pBottom;
    }
    return rect;
}

/**
 * @param {ElementRef} refOrEl
 * @returns {HTMLElement | null}
 */
function getRefElement(refOrEl) {
    return (refOrEl?.nodeType === Node.ELEMENT_NODE ? refOrEl : refOrEl.el) || null;
}

/**
 * @param {PointerEvent} ev
 */
function onClick(ev) {
    if (preventClick) {
        preventClick = false;
        safePrevent(ev, true);
    }
}

/**
 * @param {PointerEvent} ev
 */
function onContextMenu(ev) {
    if (activeInstance) {
        safePrevent(ev);
    }
}

/**
 * @param {MutationRecord[]} records
 */
function onGlobalMutation(records) {
    for (const record of records) {
        for (const node of record.addedNodes) {
            if (node.nodeName === "IFRAME" && node.contentWindow) {
                observedViews.add(node.contentWindow);
            }
        }
        for (const node of record.removedNodes) {
            if (node.nodeName === "IFRAME" && node.contentWindow) {
                observedViews.delete(node.contentWindow);
            }
        }
    }
}

/**
 * @param {KeyboardEvent} ev
 */
function onKeyDown(ev) {
    preventClick = false;
    if (activeInstance && !WHITE_LISTED_KEYS.includes(ev.key)) {
        safePrevent(ev, true);
        activeInstance._stopSequence(null, ev, `"keydown" [${ev.key}] event detected`);
    }
}

/**
 * @param {PointerEvent} ev
 */
function onPointerCancel(ev) {
    preventClick = false;
    if (activeInstance) {
        activeInstance._stopSequence(null, ev, `"pointercancel" [${ev.button}] event detected`);
    }
}

/**
 * @param {PointerEvent} ev
 */
function onPointerDown(ev) {
    preventClick = false;
    if (activeInstance) {
        activeInstance._stopSequence(null, ev, `"pointerdown" [${ev.button}] event detected`);
    }
    if (ev.button !== LEFT_CLICK) {
        return;
    }
    for (const instance of globalInstances) {
        const match = instance._findMatchingTarget(ev.target);
        if (match) {
            preventPointerDownEvent(ev, match.element);

            instance._startSequence(ev, match.element, match.container);
            break;
        }
    }
}

/**
 * @param {PointerEvent} ev
 */
function onPointerMove(ev) {
    if (activeInstance) {
        safePrevent(ev);
        activeInstance._drag(ev);
    }
}

/**
 * @param {PointerEvent} ev
 */
function onPointerUp(ev) {
    if (activeInstance) {
        activeInstance._drag(ev);
        activeInstance._stopSequence(ev.target, ev, `"pointerup" [${ev.button}] event detected`);
    }
}

function onTouchMove(ev) {
    safePrevent(ev);
}

function onTouchStart() {
    // Adds a non-passive listener on touchstart: this allows the subsequent "touchmove"
    // events to be cancelable and thus prevent parasitic "touchcancel" events to
    // be fired. Note that we DO NOT want to prevent touchstart events since they're
    // responsible of the native swipe scrolling.
}

/**
 * Converts a CSS pixel value to a number, removing the 'px' part.
 * @param {string} val
 * @returns {number}
 */
function pixelValueToNumber(val) {
    return parseFloat(val.endsWith("px") ? val.slice(0, -2) : val);
}

/**
 * In FireFox: elements with `overflow: hidden` will prevent "mouseenter"
 * and "mouseleave" events from firing on elements underneath them.
 *
 * This is the case when dragging a card by the heading. In such cases,
 * we can prevent the default action on the "pointerdown" event to allow
 * pointer events to fire properly.
 *
 * @see https://bugzilla.mozilla.org/show_bug.cgi?id=1352061
 * @see https://bugzilla.mozilla.org/show_bug.cgi?id=339293
 *
 * @param {PointerEvent} ev
 */
function preventPointerDownEvent(ev) {
    safePrevent(ev);

    const activeElement = ev.view.document.activeElement;
    if (activeElement && !activeElement.contains(ev.target)) {
        activeElement.blur();
    }

    ev.target.focus();

    if (ev.target.hasPointerCapture(ev.pointerId)) {
        ev.target.releasePointerCapture(ev.pointerId);
    }
}

/**
 * @param {unknown} value
 */
function px(value) {
    if (typeof value === "number") {
        value = value.toFixed(3);
    }
    return String(value) + "px";
}

function removeDebugCanvas() {
    if (!__debugCanvas__) {
        return;
    }
    if (__debugCanvas__.HANDLE) {
        cancelAnimationFrame(__debugCanvas__.HANDLE);
    }
    if (__debugCanvas__.SHEET) {
        __debugCanvas__.SHEET.removeRule(__debugCanvas__.RULE_INDEX);
    }
    __debugCanvas__.remove();
    __debugCanvas__ = null;
}

/**
 * @param {...keyof GLOBAL_EVENT_HANDLERS} eventTypes
 */
function removeGlobalEvent(...eventTypes) {
    for (const eventType of eventTypes) {
        const [handler, options] = GLOBAL_EVENT_HANDLERS[eventType];
        for (const view of observedViews) {
            view.removeEventListener(eventType, handler, options);
        }
    }
}

/**
 * @param {Event} ev
 * @param {boolean} [stop]
 */
function safePrevent(ev, stop) {
    if (ev.cancelable) {
        ev.preventDefault();
        if (stop) {
            ev.stopPropagation();
        }
    }
}

/**
 *
 * @param {Draggable | null} instance
 */
function setActiveInstance(instance) {
    activeInstance = instance;
    if (activeInstance) {
        addGlobalEvent("keydown", "pointercancel", "pointermove", "pointerup");
        if (hasTouch()) {
            addGlobalEvent("contextmenu", "touchstart");
        }
    } else {
        removeGlobalEvent("keydown", "pointercancel", "pointermove", "pointerup");
        if (hasTouch()) {
            removeGlobalEvent("contextmenu", "touchmove", "touchstart");
        }
    }
    if (instance?.params.debug && !__debugCanvas__) {
        attachDebugCanvas();
    } else if (!instance?.params.debug && __debugCanvas__) {
        removeDebugCanvas();
    }
}

function startObservingDragSequences() {
    addGlobalEvent("click", "pointerdown");
    globalObserver = new MutationObserver(onGlobalMutation);
    for (const view of observedViews) {
        if (view.document?.body) {
            globalObserver.observe(view.document?.body, {
                childList: true,
                subtree: true,
            });
        }
    }
}

function stopObservingDragSequences() {
    removeGlobalEvent("click", "pointerdown");
    if (globalObserver) {
        globalObserver.disconnect();
        globalObserver = null;
    }
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {DebugItemOptions} [options]
 */
function __debugCircle(x, y, radius, options) {
    if (!__debugCanvas__) {
        return;
    }
    __debugCanvas__.ITEMS.push(["circle", +x, +y, +radius, Math.PI * 2, options]);
}

/**
 * @param {string} color
 */
function __debugColor(color) {
    if (!__debugCanvas__) {
        return;
    }
    const ctx = __debugCanvas__.getContext("2d");
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {number} duration
 */
function __debugLoadingCircle(x, y, radius, duration) {
    if (!__debugCanvas__) {
        return;
    }
    const maxAngle = Math.PI * 2;
    const interval = duration / 10;
    const step = maxAngle / interval;
    const circle = ["circle", +x, +y, +radius, step];
    __debugCanvas__.ITEMS.push(circle);

    const handle = setInterval(function grow() {
        if (circle[4] >= maxAngle) {
            return clearInterval(handle);
        }
        circle[4] = Math.min(circle[4] + step, maxAngle);
    }, 10);
}

/**
 * @param {Draggable} instance
 * @param {string} label
 * @param {...unknown} args
 */
function __debugLog(instance, label, ...args) {
    if (!instance.params.debug) {
        return;
    }
    console.debug(
        `%c[%c${instance.constructor.name}%c::%c${label}%c]%c`,
        "font-weight: bold;",
        "color: #0c9; font-weight: bold;",
        "font-weight: bold;",
        "color: #fc6; font-weight: bold;",
        "font-weight: bold;",
        "",
        ...args
    );
}

/**
 * @param {number} x
 * @param {number} y
 */
function __debugPath(x, y) {
    if (!__debugCanvas__) {
        return;
    }
    const path = __debugCanvas__.ITEMS.find((item) => item[0] === "path");
    x = Math.max(Math.round(+x), 0);
    y = Math.max(Math.round(+y), 0);
    if (path) {
        const prevValues = path[1];
        path[1] = new Uint16Array(prevValues.length + 2);
        path[1].set(prevValues);
        path[1].set([x, y], prevValues.length);
    } else {
        __debugCanvas__.ITEMS.push(["path", new Uint16Array([x, y])]);
    }
}

/**
 *
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {DebugItemOptions} [options]
 */
function __debugRect(x, y, width, height, options) {
    if (!__debugCanvas__) {
        return;
    }
    __debugCanvas__.ITEMS.push([
        "rect",
        Math.floor(+x),
        Math.floor(+y),
        Math.ceil(+width),
        Math.ceil(+height),
        options,
    ]);
}

const CLASS_NAMES = {
    draggable: "o_draggable",
    mainElement: "o_draggable_dragged_element",
    optimistic: "o_draggable_optimistic",
    placeHolder: "o_draggable_placeholder",
    static: "o_draggable_static",
};
const GLOBAL_EVENT_HANDLERS = {
    click: [onClick],
    contextmenu: [onContextMenu],
    keydown: [onKeyDown],
    pointercancel: [onPointerCancel],
    pointerdown: [onPointerDown],
    pointermove: [throttleForAnimation(onPointerMove)],
    pointerup: [onPointerUp],
    touchmove: [onTouchMove, { passive: false }],
    touchstart: [onTouchStart, { passive: false }],
};
const LEFT_CLICK = 0;
const RECT_X = 0;
const RECT_Y = 1;
const RECT_W = 2;
const RECT_H = 3;
const WHITE_LISTED_KEYS = ["Alt", "AltGraph", "CapsLock", "Control", "Meta", "Shift", "Tab"];

/** @type {DraggableParameters} */
const defaultParams = {
    autoScroll: {
        speed: 10,
        threshold: 30,
    },
    elements: `.${CLASS_NAMES.draggable}`,
    followCursor: true,
    delay: 0,
    tolerance: 10,
    touchDelay: 300,
};
/** @type {Set<Draggable>} */
const globalInstances = new Set();
/** @type {Set<Window>} */
const observedViews = new Set([window.top]);
/**
 * Draggable instance with an *active* drag sequence.
 * @type {Draggable | null}
 */
let activeInstance = null;
/** @type {MutationObserver | null} */
let globalObserver = null;
let preventClick = false;
/** @type {HTMLCanvasElement | null} */
let __debugCanvas__ = null;

export class Draggable {
    /**
     * @param {DraggableParameters} [params]
     * @param {DraggableLifeCycleHooks} [lifeCycleHooks]
     */
    constructor(params, lifeCycleHooks) {
        params ||= {};

        /**
         * @private
         * @type {DraggableCurrentSequence | null}
         */
        this.current = null;
        /**
         * @private
         * @type {(() => any)[]}
         */
        this.optimisticCleanups = [];
        /**
         * @private
         * @type {DraggableParameters}
         */
        this.params = Object.create(params);
        const paramsDescriptors = Object.getOwnPropertyDescriptors(params);
        for (const property in defaultParams) {
            const descriptor = paramsDescriptors[property];
            if (
                !descriptor ||
                ("value" in descriptor &&
                    (descriptor.value === null || descriptor.value === undefined))
            ) {
                this.params[property] = defaultParams[property];
            }
        }
        /** @type {DraggableState} */
        this.state = {
            dragging: false,
        };
        if (lifeCycleHooks) {
            if (lifeCycleHooks.wrapState) {
                this.state = lifeCycleHooks.wrapState?.(this.state);
            }
            lifeCycleHooks.update(this._update.bind(this));
            lifeCycleHooks.destroy(this._destroy.bind(this));
        }

        /** @type {typeof this._callHook} */
        this._callOnDrag = throttleForAnimation(this._callHook.bind(this, "onDrag"));
    }

    //-------------------------------------------------------------------------
    // Public
    //-------------------------------------------------------------------------

    cleanupOptimisticMoves() {
        for (const cleanup of this.optimisticCleanups) {
            cleanup();
        }
        this.optimisticCleanups.length = 0;
    }

    //-------------------------------------------------------------------------
    // Private
    //-------------------------------------------------------------------------

    /**
     * @private
     * @param  {() => any} cleanupFn
     * @param  {{ optimistic?: boolean }} [options]
     */
    _addCleanup(cleanupFn, options) {
        if (!this.current) {
            return;
        }
        if (typeof cleanupFn === "function") {
            if (options?.optimistic) {
                this.optimisticCleanups.push(cleanupFn);
            } else {
                this.current.cleanups?.push(cleanupFn);
            }
        }
    }

    /**
     * @private
     * @param {HTMLElement} element
     */
    _attachPlaceHolder(element) {
        const placeHolder = element.cloneNode(true);
        placeHolder.classList.add(CLASS_NAMES.placeHolder);
        element.after(placeHolder);

        this._addCleanup(this._detachPlaceHolder.bind(this, placeHolder));

        return placeHolder;
    }

    /**
     * Applies scroll to the container if the current element is near the edge of
     * the container.
     *
     * @private
     * @param {number} deltaTime
     */
    _autoScroll(deltaTime) {
        const {
            container,
            element,
            pointer: { x: pointerX, y: pointerY },
            scrollParents: [scrollParentX, scrollParentY],
        } = this.current;
        const {
            autoScroll: { direction, speed, threshold },
        } = this.params;
        const dir = direction || "both";
        const elRect = getRect(element);
        const xRect = getRect(scrollParentX);
        const yRect = getRect(scrollParentY);

        // "getBoundingClientRect()"" (used in "getRect()") gives the
        // distance from the element's top to the viewport, excluding
        // scroll position. Only the "document.scrollingElement" element
        // ("<html>") accounts for scrollTop.
        if (scrollParentY === container?.ownerDocument.scrollingElement) {
            yRect[RECT_Y] += scrollParentY.scrollTop;
        }

        const correctedSpeed = (speed / 16) * deltaTime;
        const diff = {};
        if (xRect) {
            const maxWidth = xRect[RECT_X] + xRect[RECT_W];
            const xMin = Math.min(pointerX, elRect[RECT_X]);
            const xMax = Math.max(pointerX, elRect[RECT_X] + elRect[RECT_W]);
            if (xMin <= xRect[RECT_X] + threshold) {
                diff.x = [xMin - xRect[RECT_X], -1];
            } else if (xMax >= maxWidth - threshold) {
                diff.x = [maxWidth - xMax, 1];
            }
        }
        if (yRect) {
            const maxHeight = yRect[RECT_Y] + yRect[RECT_H];
            const yMin = Math.min(pointerY, elRect[RECT_Y]);
            const yMax = Math.max(pointerY, elRect[RECT_Y] + elRect[RECT_H]);
            if (yMin <= yRect[RECT_Y] + threshold) {
                diff.y = [yMin - yRect[RECT_Y], -1];
            } else if (yMax >= maxHeight - threshold) {
                diff.y = [maxHeight - yMax, 1];
            }
        }

        if ((dir === "both" || dir === "horizontal") && diff.x) {
            const [delta, sign] = diff.x;
            if (
                (sign < 0 && scrollParentX.scrollLeft > 0) ||
                (sign > 0 && scrollParentX.scrollLeft + xRect[RECT_W] < scrollParentX.scrollWidth)
            ) {
                scrollParentX.addEventListener("scroll", this._onScroll.bind(this), {
                    once: true,
                });
                scrollParentX.scrollBy({
                    left: (1 - Math.max(delta, 0) / threshold) * correctedSpeed * sign,
                });
            }
        }
        if ((dir === "both" || dir === "vertical") && diff.y) {
            const [delta, sign] = diff.y;
            if (
                (sign < 0 && scrollParentY.scrollTop > 0) ||
                (sign > 0 && scrollParentY.scrollTop + yRect[RECT_H] < scrollParentY.scrollHeight)
            ) {
                scrollParentY.addEventListener("scroll", this._onScroll.bind(this), {
                    once: true,
                });
                scrollParentY.scrollBy({
                    top: (1 - Math.max(delta, 0) / threshold) * correctedSpeed * sign,
                });
            }
        }
    }

    /**
     * @private
     * @param {keyof DraggableHooks} name
     * @param {unknown} payload
     */
    _callHook(name, payload) {
        const hook = this.params[name];
        let result = null;
        if (typeof hook === "function") {
            result = hook.call(this, payload);
        }
        __debugLog(this, name, payload, result);
        return result;
    }

    /**
     * @private
     * @param {HTMLElement} target
     */
    _canDrop(target) {
        if (!target) {
            // No target on which to drop the current element
            return false;
        }

        if (!this.current?.element.isConnected) {
            // Dragged target is not in the DOM anymore
            return false;
        }

        // Let the owner decide if the given target is "droppable"
        return this._callHook("canDrop", { target }) ?? true;
    }

    /**
     * @private
     */
    _destroy() {
        if (!globalInstances.has(this)) {
            return;
        }
        if (this === activeInstance) {
            this._stopSequence(null, null, "draggable instance destroyed");
        }
        this.cleanupOptimisticMoves();
        globalInstances.delete(this);
        if (!globalInstances.size) {
            stopObservingDragSequences();
        }
    }

    /**
     * @private
     * @param {HTMLElement} placeHolder
     */
    _detachPlaceHolder(placeHolder) {
        placeHolder.remove();
    }

    /**
     * @private
     * @param {PointerEvent} ev
     */
    _drag(ev) {
        __debugPath(this.current.pointer.x, this.current.pointer.y);
        if (this.current) {
            this._updatePointerPosition(ev);

            if (this.current.timeout) {
                if (this._hasMovedPassedTolerance()) {
                    this._stopSequence(null, ev, "pointer moved too far");
                }
                return;
            }
        }
        if (!this.state.dragging && this.current?.element && this._hasMovedPassedTolerance()) {
            this._startDragging();
        }
        if (this.state.dragging) {
            if (this.params.followCursor) {
                this._moveToPointer(this.current.element);
            }
            this._callOnDrag({ event: ev });
        }
    }

    /**
     * @private
     * @param {HTMLElement} target
     */
    _findMatchingTarget(target) {
        const { container, elements, handle } = this.params;

        // 1. Check that target is within (or is) a matching element
        const matchingElement = getClosestElement(target, elements);
        if (!matchingElement) {
            return false;
        }

        // 2. Check that the target is within the handle (if any)
        if (handle && !target.closest(handle)) {
            return false;
        }

        // 3. Check that matching element is within container (if any)
        let containerElement = null;
        if (container) {
            containerElement =
                typeof container === "string"
                    ? target.ownerDocument.querySelector(container)
                    : getRefElement(container);
            if (!containerElement?.contains(matchingElement)) {
                return false;
            }
        }

        // 4. Call "canDrag" to check with owner if sequence can start
        const canDrag =
            this._callHook("canDrag", {
                target: matchingElement,
            }) ?? true;
        if (!canDrag) {
            return false;
        }

        return {
            container: containerElement,
            element: matchingElement,
        };
    }

    /**
     * @private
     * @param {HTMLElement} element
     * @param {SimpleRect} rect
     */
    _freezeAndDetach(element, [x, y, width, height]) {
        this._addCleanup(globalAttributeManager.save(element, "class", "style"), {
            optimistic: this.params.optimistic,
        });
        element.classList.add(CLASS_NAMES.mainElement);
        setStyleFromEntries(element, [
            ["--_width", px(width)],
            ["--_height", px(height)],
            ["--_offset-x", px(this.current.pointer.startX - x)],
            ["--_offset-y", px(this.current.pointer.startY - y)],
        ]);
        this._moveToPointer(element);

        __debugRect(x, y, width, height, {
            label: `X: ${x}, Y: ${y}`,
            color: "purple",
        });
        if (this.current.container) {
            const [x, y, width, height] = getRect(this.current.container);
            __debugRect(x, y, width, height, {
                label: `X: ${x}, Y: ${y}`,
                color: "red",
            });
        }
    }

    _getDelay() {
        return this.current.pointer.type !== "mouse"
            ? this.params.touchDelay || this.params.delay
            : this.params.delay;
    }

    /**
     * @private
     */
    _hasMovedPassedTolerance() {
        const { tolerance } = this.params;
        if (!tolerance) {
            return true;
        }
        const draggedDistance = Math.hypot(
            this.current.pointer.x - this.current.pointer.startX,
            this.current.pointer.y - this.current.pointer.startY
        );
        return draggedDistance >= tolerance;
    }

    /**
     * @param {HTMLElement} element
     */
    _moveToPointer(element) {
        const styleEntries = [
            ["--_x", px(this.current.pointer.x)],
            ["--_y", px(this.current.pointer.y)],
        ];
        if (this.current.container) {
            const [x, y, width, height] = getRect(this.current.container, {
                trimBorder: true,
                trimPadding: true,
            });
            const view = element.ownerDocument.defaultView;
            styleEntries.push(
                ["--_min-x", px(Math.max(x, 0))],
                ["--_max-x", px(Math.min(x + width, view.innerWidth))],
                ["--_min-y", px(Math.max(y, 0))],
                ["--_max-y", px(Math.min(y + height, view.innerHeight))]
            );
        }
        setStyleFromEntries(element, styleEntries);
    }

    /**
     * @param {Event} ev
     */
    _onScroll(ev) {
        if (this.state.dragging) {
            this._callOnDrag({ event: ev });
        }
    }

    _startDragging() {
        this.state.dragging = true;
        preventClick = true;

        __debugColor("green");

        if (this.current.timeout) {
            clearTimeout(this.current.timeout);
        }
        this.current.timeout = null;

        const { element, pointer } = this.current;
        const { autoScroll, followCursor, groups, placeHolder } = this.params;
        this.current.scrollParents = [closestScrollableX(element), closestScrollableY(element)];
        if (groups) {
            this.current.group = getClosestElement(element, groups);
        }
        if (followCursor) {
            const rect = getRect(element);
            this.cleanupOptimisticMoves();
            if (placeHolder) {
                this.current.placeHolder = this._attachPlaceHolder(element);
            }
            this._freezeAndDetach(element, rect);
        } else {
            this.cleanupOptimisticMoves();
            this._addCleanup(globalAttributeManager.save(element, "class"));
            element.classList.add(CLASS_NAMES.static);
        }

        element.setPointerCapture(pointer.id);
        if (hasTouch()) {
            addGlobalEvent("touchmove");
        }

        if (autoScroll && (this.current.scrollParents[0] || this.current.scrollParents[1])) {
            const stopAutoScroll = setRecurringAnimationFrame(this._autoScroll.bind(this));
            this._addCleanup(stopAutoScroll);
        }

        this._callHook("onDragStart", {});
    }

    /**
     * @private
     * @param {HTMLElement} target
     * @param {Event} [event]
     * @param {string} [reason]
     */
    _stopDragging(target, event, reason) {
        if (this._canDrop(target)) {
            this._callHook("onDrop", {
                event,
                target,
            });
        }
        this._callHook("onDragEnd", {
            event,
            reason: reason || "unknown reason",
            target,
        });
        this.state.dragging = false;
        this.current.element.releasePointerCapture(this.current.pointer.id);
    }

    /**
     * @param {PointerEvent} ev
     * @param {HTMLElement} element
     * @param {HTMLElement | null} [container]
     */
    _startSequence(ev, element, container) {
        setActiveInstance(this);

        this.current = {
            cleanups: [],
            container,
            element,
            group: null,
            pointer: {
                id: ev.pointerId,
                startX: ev.clientX,
                startY: ev.clientY,
                type: ev.pointerType,
                x: ev.clientX,
                y: ev.clientY,
            },
            scrollParents: [],
            timeout: null,
        };
        if (this.params.groups) {
            this.current.group = getClosestElement(element, this.params.groups);
        }
        const delay = this._getDelay();
        if (delay) {
            __debugLoadingCircle(
                this.current.pointer.x,
                this.current.pointer.y,
                this.params.tolerance || 10,
                delay
            );
            if (isBrowserFirefox()) {
                // On Firefox mobile, long-touch events trigger an unpreventable
                // context menu to appear. To prevent this, all linkes are removed
                // from the dragged elements during the drag sequence.
                const links = [...element.querySelectorAll("[href]")];
                if (element.hasAttribute("href")) {
                    links.unshift(element);
                }
                for (const link of links) {
                    removeAttribute(link, "href");
                }
            }
            if (isIOS()) {
                // On Safari mobile, any image can be dragged regardless
                // of the 'user-select' property.
                for (const image of element.getElementsByTagName("img")) {
                    setAttribute(image, "draggable", false);
                }
            }
            this.current.timeout = setTimeout(this._startDragging.bind(this), delay);
        } else {
            __debugCircle(
                this.current.pointer.x,
                this.current.pointer.y,
                this.params.tolerance || 10
            );
        }

        this._callHook("onSequenceStart", { event: ev });
    }

    /**
     * @private
     * @param {HTMLElement | null} target
     * @param {Event | null} [event]
     * @param {string} [reason]
     */
    _stopSequence(target, event, reason) {
        GLOBAL_EVENT_HANDLERS.pointermove[0].cancel();
        this._callOnDrag.cancel();

        if (this.current?.timeout) {
            clearTimeout(this.current?.timeout);
        }
        if (this.state.dragging) {
            this._stopDragging(target, event, reason);
        }

        for (const cleanup of this.current.cleanups) {
            cleanup();
        }

        setActiveInstance(null);
        this.current = null;

        this._callHook("onSequenceEnd", { event });
    }

    _update() {
        if (globalInstances.has(this)) {
            return;
        }
        if (!globalInstances.size) {
            startObservingDragSequences();
        }
        globalInstances.add(this);
        this.cleanupOptimisticMoves();
    }

    /**
     * @param {PointerEvent} ev
     */
    _updatePointerPosition(ev) {
        this.current.pointer.x = ev.clientX;
        this.current.pointer.y = ev.clientY;
    }
}

/**
 * @param {HTMLElement} element
 * @param  {...string} classNames
 */
export function addClass(element, ...classNames) {
    if (!element || !classNames.length) {
        return;
    }
    if (activeInstance) {
        activeInstance._addCleanup(globalAttributeManager.save(element, "class"));
    }
    element.classList.add(...classNames);
}

/**
 * @param {HTMLElement} element
 * @param {string} attribute
 */
export function removeAttribute(element, attribute) {
    if (!element || !attribute) {
        return;
    }
    if (activeInstance) {
        activeInstance._addCleanup(globalAttributeManager.save(element, attribute));
    }
    element.removeAttribute(attribute);
}

/**
 * @param {HTMLElement} element
 * @param  {...string} classNames
 */
export function removeClass(element, ...classNames) {
    if (!element || !classNames.length) {
        return;
    }
    if (activeInstance) {
        activeInstance._addCleanup(globalAttributeManager.save(element, "class"));
    }
    element.classList.remove(...classNames);
}

/**
 * @param {HTMLElement} element
 * @param {string} attribute
 * @param {string | number} value
 */
export function setAttribute(element, attribute, value) {
    if (!element || !attribute) {
        return;
    }
    if (activeInstance) {
        activeInstance._addCleanup(globalAttributeManager.save(element, attribute));
    }
    element.setAttribute(attribute, String(value));
}

/**
 * Adds style to an element to be cleaned up after the next drag sequence has
 * stopped.
 * @param {HTMLElement} el
 * @param {Record<string, string | number>} style
 */
export function setStyle(element, style) {
    const entries = Object.entries(style);
    if (!element || !style || !entries.length) {
        return;
    }
    if (activeInstance) {
        activeInstance._addCleanup(globalAttributeManager.save(element, "style"));
    }
    setStyleFromEntries(element, entries);
}
