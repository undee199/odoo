import { closestElement } from "@html_editor/utils/dom_traversal";

export function visitNode(el, callback) {
    const iterators = [[el]];
    while (iterators.length) {
        const it = iterators.pop();
        for (const _el of it) {
            const doChildren = callback(_el);
            if (doChildren === false) {
                continue;
            }
            iterators.push(_el.children);
        }
    }
}

/**
 * @param {HTMLElement} element
 */
export function getQwebVariables(element) {
    if (!element) {
        return {};
    }
    const nodeOeContext = element.closest("[oe-context]");
    let availableQwebVariables =
        nodeOeContext && JSON.parse(nodeOeContext.getAttribute("oe-context"));

    const isInHeaderFooter = closestElement(element, ".header,.footer");
    let initialQwebVar;
    if (isInHeaderFooter) {
        const companyVars = Object.entries(availableQwebVariables).filter(
            ([k, v]) => v.model === "res.company"
        );
        initialQwebVar = companyVars[0]?.[0];
        availableQwebVariables = Object.fromEntries(companyVars);
    } else {
        initialQwebVar = getOrderedTAs(element)[0] || "";
    }
    return {
        isInHeaderFooter,
        availableQwebVariables: availableQwebVariables || {},
        initialQwebVar,
    };
}

function getOrderedTAs(node) {
    const results = [];
    while (node) {
        const closest = node.closest("[t-foreach]");
        if (closest) {
            results.push(closest.getAttribute("t-as"));
            node = closest.parentElement;
        } else {
            node = null;
        }
    }
    return results;
}
