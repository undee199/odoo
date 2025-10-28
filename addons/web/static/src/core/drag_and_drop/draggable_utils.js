/**
 * Transforms a camelCased string to return its kebab-cased version.
 * Typically used to generate CSS properties from JS objects.
 *
 * @param {string} str
 * @returns {string}
 */
function camelToKebab(str) {
    return str.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
}

const R_BANG = /\s*!\s*/;

/**
 * @param {HTMLElement} element
 * @param {Iterable<[string, string | number]>} styleEntries
 */
export function setStyleFromEntries(element, styleEntries) {
    for (const [property, valueAndPriority] of styleEntries) {
        const [value, priority] = String(valueAndPriority).split(R_BANG);
        element.style.setProperty(camelToKebab(property), value, priority);
    }
}

export class AttributeManager {
    /** @type {WeakMap<HTMLElement, Record<string, string>>} */
    cache = new WeakMap();

    /**
     * @param {HTMLElement} element
     */
    restore(element) {
        if (!this.cache.has(element)) {
            return;
        }
        const attributeCache = this.cache.get(element);
        for (const [attribute, value] of Object.entries(attributeCache)) {
            if (value === null) {
                element.removeAttribute(attribute);
            } else {
                element.setAttribute(attribute, attributeCache[attribute]);
            }
        }
        this.cache.delete(element);
    }

    /**
     * @param {HTMLElement} element
     * @param {...string} attributes
     */
    save(element, ...attributes) {
        let returnRestore;
        if (!this.cache.has(element)) {
            this.cache.set(element, {});
            returnRestore = true;
        }
        const attributeCache = this.cache.get(element);
        for (const attribute of attributes) {
            if (!(attribute in attributeCache)) {
                attributeCache[attribute] = element.hasAttribute(attribute)
                    ? element.getAttribute(attribute)
                    : null;
            }
        }
        if (returnRestore) {
            return this.restore.bind(this, element);
        }
    }
}

export const globalAttributeManager = new AttributeManager();
