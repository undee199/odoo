import { test, expect } from "@odoo/hoot";
import { setupPosEnv, getFilledOrder } from "@point_of_sale/../tests/unit/utils";
import { definePosModels } from "@point_of_sale/../tests/unit/data/generate_model_definitions";

definePosModels();

<<<<<<< 93a1af84b8d37db600e41cbf58b0bfef62843352
describe("restaurant.order.course", () => {
    test("name returns localized name with index", async () => {
        const store = await setupPosEnv();
        store.addNewOrder();
        const course = store.addCourse();
        expect(course.name).toBe("Course 1");
    });

    test("isSelected", async () => {
        const store = await setupPosEnv();
        const order = store.addNewOrder();
        const course = store.addCourse();
        order.selectCourse(course);
        expect(course.isSelected()).toBe(true);
    });

    test("isEmpty", async () => {
        const store = await setupPosEnv();
        store.addNewOrder();
        const course = store.addCourse();
        course.line_ids = [];
        expect(course.isEmpty()).toBe(true);
    });

    test("isReadyToFire", async () => {
        const store = await setupPosEnv();
        const order = await getFilledOrder(store);
        const course = store.addCourse();
        const line = order.lines[0];
        line.course_id = course;
        course.line_ids = [line];
        expect(course.isReadyToFire()).toBe(true);
    });

    test("isNew", async () => {
        const store = await setupPosEnv();
        store.addNewOrder();
        const course = store.addCourse();
        expect(course.isNew()).toBe(true);
    });
||||||| a5c2f140db215765d628c9aa730bf13bf9cd2e6e
describe("restaurant.order.course", () => {
    test("name returns localized name with index", async () => {
        const store = await setupPosEnv();
        store.addNewOrder();
        const course = store.addCourse();
        expect(course.name).toBe("Course 1");
    });

    test("isSelected", async () => {
        const store = await setupPosEnv();
        const order = store.addNewOrder();
        const course = store.addCourse();
        order.selectCourse(course);
        expect(course.isSelected()).toBe(true);
    });

    test("isEmpty", async () => {
        const store = await setupPosEnv();
        store.addNewOrder();
        const course = store.addCourse();
        course.line_ids = [];
        expect(course.isEmpty()).toBe(true);
    });

    test("isReadyToFire", async () => {
        const store = await setupPosEnv();
        const order = await getFilledOrder(store);
        const course = store.addCourse();
        const line = order.lines[0];
        line.course_id = course;
        course.line_ids = [line];
        expect(course.isReadyToFire()).toBe(true);
    });
=======
test("name returns localized name with index", async () => {
    const store = await setupPosEnv();
    store.addNewOrder();
    const course = store.addCourse();
    expect(course.name).toBe("Course 1");
});

test("isSelected", async () => {
    const store = await setupPosEnv();
    const order = store.addNewOrder();
    const course = store.addCourse();
    order.selectCourse(course);
    expect(course.isSelected()).toBe(true);
});

test("isEmpty", async () => {
    const store = await setupPosEnv();
    store.addNewOrder();
    const course = store.addCourse();
    course.line_ids = [];
    expect(course.isEmpty()).toBe(true);
});

test("isReadyToFire", async () => {
    const store = await setupPosEnv();
    const order = await getFilledOrder(store);
    const course = store.addCourse();
    const line = order.lines[0];
    line.course_id = course;
    course.line_ids = [line];
    expect(course.isReadyToFire()).toBe(true);
>>>>>>> 0600131c068e1021fd88b12bdd7b511e11bb9f2d
});
