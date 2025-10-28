import { test, expect } from "@odoo/hoot";
import { mountWithCleanup } from "@web/../tests/web_test_helpers";
import { setupPosEnv } from "../utils";
import { ProductScreen } from "@point_of_sale/app/screens/product_screen/product_screen";
import { definePosModels } from "../data/generate_model_definitions";

definePosModels();

test("_getProductByBarcode", async () => {
    const store = await setupPosEnv();
    store.addNewOrder();
    const order = store.getOrder();
    const comp = await mountWithCleanup(ProductScreen, { props: { orderUuid: order.uuid } });
    await comp.addProductToOrder(store.models["product.template"].get(5));

<<<<<<< 93a1af84b8d37db600e41cbf58b0bfef62843352
        expect(order.amount_total).toBe(3.45);
        expect(comp.total).toBe("$\u00a03.45");
        expect(comp.items).toBe("1");
||||||| a5c2f140db215765d628c9aa730bf13bf9cd2e6e
        expect(order.displayPrice).toBe(3.45);
        expect(comp.total).toBe("$\u00a03.45");
        expect(comp.items).toBe("1");
=======
    expect(order.displayPrice).toBe(3.45);
    expect(comp.total).toBe("$\u00a03.45");
    expect(comp.items).toBe("1");
>>>>>>> 0600131c068e1021fd88b12bdd7b511e11bb9f2d

<<<<<<< 93a1af84b8d37db600e41cbf58b0bfef62843352
        const productByBarcode = await comp._getProductByBarcode({ base_code: "test_test" });
        expect(productByBarcode.id).toEqual(5);
    });

    test("fastValidate", async () => {
        const store = await setupPosEnv();
        store.addNewOrder();
        const order = store.getOrder();
        const fastPaymentMethod = order.config.fast_payment_method_ids[0];
        const productScreen = await mountWithCleanup(ProductScreen, {
            props: { orderUuid: order.uuid },
        });
        await productScreen.addProductToOrder(store.models["product.template"].get(5));

        expect(order.amount_total).toBe(3.45);
        expect(productScreen.total).toBe("$\u00a03.45");
        expect(productScreen.items).toBe("1");

        await productScreen.fastValidate(fastPaymentMethod);

        expect(order.payment_ids[0].payment_method_id).toEqual(fastPaymentMethod);
        expect(order.state).toBe("paid");
        expect(order.amount_paid).toBe(3.45);
    });
||||||| a5c2f140db215765d628c9aa730bf13bf9cd2e6e
        const productByBarcode = await comp._getProductByBarcode({ base_code: "test_test" });
        expect(productByBarcode.id).toEqual(5);
    });

    test("fastValidate", async () => {
        const store = await setupPosEnv();
        store.addNewOrder();
        const order = store.getOrder();
        const fastPaymentMethod = order.config.fast_payment_method_ids[0];
        const productScreen = await mountWithCleanup(ProductScreen, {
            props: { orderUuid: order.uuid },
        });
        await productScreen.addProductToOrder(store.models["product.template"].get(5));

        expect(order.displayPrice).toBe(3.45);
        expect(productScreen.total).toBe("$\u00a03.45");
        expect(productScreen.items).toBe("1");

        await productScreen.fastValidate(fastPaymentMethod);

        expect(order.payment_ids[0].payment_method_id).toEqual(fastPaymentMethod);
        expect(order.state).toBe("paid");
        expect(order.amount_paid).toBe(3.45);
    });
=======
    const productByBarcode = await comp._getProductByBarcode({ base_code: "test_test" });
    expect(productByBarcode.id).toEqual(5);
});

test("fastValidate", async () => {
    const store = await setupPosEnv();
    store.addNewOrder();
    const order = store.getOrder();
    const fastPaymentMethod = order.config.fast_payment_method_ids[0];
    const productScreen = await mountWithCleanup(ProductScreen, {
        props: { orderUuid: order.uuid },
    });
    await productScreen.addProductToOrder(store.models["product.template"].get(5));

    expect(order.displayPrice).toBe(3.45);
    expect(productScreen.total).toBe("$\u00a03.45");
    expect(productScreen.items).toBe("1");

    await productScreen.fastValidate(fastPaymentMethod);

    expect(order.payment_ids[0].payment_method_id).toEqual(fastPaymentMethod);
    expect(order.state).toBe("paid");
    expect(order.amount_paid).toBe(3.45);
>>>>>>> 0600131c068e1021fd88b12bdd7b511e11bb9f2d
});
