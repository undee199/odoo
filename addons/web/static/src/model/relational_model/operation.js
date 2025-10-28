export class Operation {
    static supportedOperators = [];
    /**
     * @param {string} operator
     * @param {String} operand
     */
    constructor(operator, operand) {
        this.operator = operator;
        this.operand = operand;
        if (!this.constructor.supportedOperators.includes(this.operator)) {
            throw new Error(`Operator ${this.operator} not supported on ${this.constructor.name}`);
        }
        this.setup();
    }

    setup() {}

    get textContent() {
        return `${this.operator} ${this.operand}`;
    }
}

export class DateTimeOperation extends Operation {
    static supportedOperators = ["+", "-"];

    setup() {
        const match = this.operand.trim().match(/^(-?\d+)\s*([dwmyHMS])?$/);
        this.amount = parseInt(match[1], 10);
        this.unit = match[2] || "d";
        const smartDateUnits = {
            d: "days",
            m: "months",
            w: "weeks",
            y: "years",
            H: "hours",
            M: "minutes",
            S: "seconds",
        };
        this.luxonUnit = smartDateUnits[this.unit];
    }

    compute(value) {
        const delta = { [this.luxonUnit]: this.amount };
        return this.operator === "+" ? value.plus(delta) : value.minus(delta);
    }

    get textContent() {
        const unit = this.amount <= 1 ? this.luxonUnit.slice(0, -1) : this.luxonUnit;
        return `${this.operator} ${this.amount} ${unit}`;
    }
}

export class ArithmeticOperation extends Operation {
    static supportedOperators = ["+", "-", "/", "*"];

    compute(value) {
        switch (this.operator) {
            case "+":
                return value + this.operand;
            case "-":
                return value - this.operand;
            case "*":
                return value * this.operand;
            case "/":
                return value / this.operand;
            default:
                throw new Error(`Unsupported operator: ${this.operator}`);
        }
    }
}
