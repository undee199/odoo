import { test, expect } from "@odoo/hoot";
import { setupPosEnv } from "../utils";
import { definePosModels } from "../data/generate_model_definitions";

definePosModels();

<<<<<<< 93a1af84b8d37db600e41cbf58b0bfef62843352
describe("pos.category", () => {
    test("getAllChildren", async () => {
        const store = await setupPosEnv();
        const category = store.models["pos.category"].get(3);
        const children = category.getAllChildren();
        expect(children).toEqual([
            store.models["pos.category"].get(3),
            store.models["pos.category"].get(4),
            store.models["pos.category"].get(5),
        ]);
    });

    test("get allParents", async () => {
        const store = await setupPosEnv();
        const category = store.models["pos.category"].get(5);
        const parent = category.allParents;
        expect(parent[0].id).toEqual(3);
    });

    test("get associatedProducts", async () => {
        const store = await setupPosEnv();
        const category = store.models["pos.category"].get(3);
        const associatedProducts = category.associatedProducts;
        expect(associatedProducts).toEqual([
            store.models["product.template"].get(14),
            store.models["product.template"].get(12),
            store.models["product.template"].get(13),
        ]);
    });
||||||| a5c2f140db215765d628c9aa730bf13bf9cd2e6e
describe("pos.category", () => {
    test("getAllChildren", async () => {
        const store = await setupPosEnv();
        const category = store.models["pos.category"].get(3);
        const children = category.getAllChildren();
        expect(children.map((c) => c.id).sort()).toEqual([3, 4, 5]);
    });

    test("get allParents", async () => {
        const store = await setupPosEnv();
        const category = store.models["pos.category"].get(5);
        const parent = category.allParents;
        expect(parent[0].id).toEqual(3);
    });

    test("get associatedProducts", async () => {
        const store = await setupPosEnv();
        const category = store.models["pos.category"].get(3);
        const associatedProducts = category.associatedProducts;
        expect(associatedProducts.map((p) => p.id).sort()).toEqual([12, 13, 14]);
    });
=======
test("getAllChildren", async () => {
    const store = await setupPosEnv();
    const category = store.models["pos.category"].get(3);
    const children = category.getAllChildren();
    expect(children.map((c) => c.id).sort()).toEqual([3, 4, 5]);
});

test("get allParents", async () => {
    const store = await setupPosEnv();
    const category = store.models["pos.category"].get(5);
    const parent = category.allParents;
    expect(parent[0].id).toEqual(3);
});

test("get associatedProducts", async () => {
    const store = await setupPosEnv();
    const category = store.models["pos.category"].get(3);
    const associatedProducts = category.associatedProducts;
    expect(associatedProducts.map((p) => p.id).sort()).toEqual([12, 13, 14]);
>>>>>>> 0600131c068e1021fd88b12bdd7b511e11bb9f2d
});
