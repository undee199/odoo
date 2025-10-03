import { BaseOptionComponent, useDomState } from "@html_builder/core/utils";

export class TranslateAttributeOption extends BaseOptionComponent {
    static template = "website.TranslateAttributeOption";
    static props = {
        getTranslationInfo: { Function },
        translatableAttributes: { Array },
    };

    setup() {
        super.setup();
        this.state = useDomState((editingElement) => {
            const elTranslationInfo = this.props.getTranslationInfo(editingElement);
            return {
                availableAttributes: this.props.translatableAttributes.filter((attr) => {
                    if (attr.attribute === "value" && editingElement.tagName === "TEXTAREA") {
                        return !!elTranslationInfo.textContent;
                    }
                    return (
                        editingElement.hasAttribute(attr.attribute) &&
                        !!elTranslationInfo[attr.attribute]
                    );
                }),
            };
        });
    }
}
