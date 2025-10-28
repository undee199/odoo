import { BuilderAction } from "@html_builder/core/builder_action";
import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";

const translatableImgSelector = "img.o_editable_attribute";
const translatableVideoSelector = ".media_iframe_video:has(iframe.o_editable_attribute)";
const translatableFileSelector = ".o_file_box:has(a.o_editable_attribute)";

export class MediaTranslationPlugin extends Plugin {
    static id = "mediaTranslation";
    static dependencies = ["history", "imagePostProcess", "media", "media_website", "translation"];
    static shared = ["translateMedia"];

    resources = {
        builder_options: [
            {
                template: "website.ImgTranslationOption",
                selector: translatableImgSelector,
                isTranslationOption: true,
            },
            {
                template: "website.VideoTranslationOption",
                selector: translatableVideoSelector,
                isTranslationOption: true,
            },
            {
                template: "website.DocumentTranslationOption",
                selector: translatableFileSelector,
                isTranslationOption: true,
            },
        ],
        builder_actions: {
            TranslateMediaSrcAction,
        },
        image_saved_handlers: (imgEl) => {
            if (this.dependencies.translation.getTranslationInfo(imgEl)) {
                const translatedSrc = imgEl.getAttribute("src");
                this.dependencies.translation.updateTranslationMap(
                    imgEl,
                    translatedSrc,
                    "data-oe-translatable-link"
                );
            }
        },
    };

    setup() {
        this.savingMap = {
            images: this.saveImage.bind(this),
            videos: this.saveVideo.bind(this),
            documents: this.saveDocument.bind(this),
        };
        const translatableMediaSelector = [
            translatableImgSelector,
            translatableVideoSelector,
            translatableFileSelector,
        ].join(", ");

        this.addDomListener(this.editable, "dblclick", async (ev) => {
            const targetEl = ev.target.closest(translatableMediaSelector);
            if (!targetEl) {
                return;
            }
            if (this.isReplaceableMedia(targetEl)) {
                const mediaType = this.getMediaType(targetEl);
                this.dependencies.media_website.onDblClickEditableMedia(targetEl, async () => {
                    await this.translateMedia(targetEl, mediaType);
                });
            }
        });
        this.addDomListener(this.editable, "click", (ev) => {
            const targetEl = ev.target.closest(translatableMediaSelector);
            if (!targetEl) {
                return;
            }
            if (this.isReplaceableMedia(targetEl)) {
                this.dependencies.media_website.openImageTooltip(targetEl);
            }
        });
    }

    getMediaType(el) {
        if (el.matches(translatableImgSelector)) {
            return "images";
        }
        if (el.matches(translatableVideoSelector)) {
            return "videos";
        }
        if (el.matches(translatableFileSelector)) {
            return "documents";
        }
    }
    /**
     * @param {HTMLElement} mediaEl
     * @returns {Boolean}
     */
    isReplaceableMedia(mediaEl) {
        if (this.getMediaType(mediaEl) === "videos") {
            mediaEl = mediaEl.querySelector("iframe.o_editable_attribute");
        } else if (this.getMediaType(mediaEl) === "documents") {
            mediaEl = mediaEl.querySelector("a.o_editable_attribute");
        }
        // An element marked `.o_translatable_attribute` means that it went
        // through `findOEditable` and `buildTranslationInfoMap` in the
        // TranslationPlugin. We can rely on that information.
        return mediaEl.classList.contains("o_translatable_attribute");
    }

    async translateMedia(element, mediaType) {
        await new Promise((resolve) => {
            const onClose = this.dependencies.media.openMediaDialog({
                onlyImages: mediaType === "images",
                noImages: mediaType !== "images",
                visibleTabs: [mediaType.toUpperCase()],

                node: element,
                save: async (newMediaEl) => {
                    await this.savingMap[mediaType](element, newMediaEl);
                    this.dependencies.history.addStep(); // Needed for the dblclick
                },
            });
            onClose.then(resolve);
        });
    }

    async saveImage(editingElement, newImgEl) {
        // TODO: this is a one-to-one "translation" of the image.
        // We bring back from the original image all the manipulations that
        // have been done: shape, resizing, filters... But if the image is
        // different, those options should also be adaptable. We should have
        // translation options to handle the new image exactly like what's
        // possible in the builder.
        const newDataset = {
            // Keep the original image data, especially oe-translate ones.
            ...editingElement.dataset,
            // Override with the translated image data.
            ...newImgEl.dataset,
        };
        editingElement.setAttribute("src", newImgEl.getAttribute("src"));
        const updateImageAttributes = await this.dependencies.imagePostProcess.processImage({
            img: editingElement,
            newDataset,
        });
        updateImageAttributes();
    }

    saveVideo(editingElement, newVideoEl) {
        const originalLink =
            this.dependencies.translation.getTranslationInfo(editingElement)["data-oe-expression"]
                .translation;
        const newSrc = newVideoEl.querySelector("iframe").getAttribute("src");
        editingElement.setAttribute("data-oe-expression", newSrc);
        const iframeEl = editingElement.querySelector("iframe");
        iframeEl.setAttribute("src", newSrc);
        editingElement.classList.add("oe_translated");
        this.dependencies.history.applyCustomMutation({
            apply: () => {
                this.dependencies.translation.updateTranslationMap(
                    iframeEl,
                    newSrc,
                    "data-oe-translatable-link"
                );
                // No need to also update `data-oe-expression` in the map,
                // as it's the same link.
            },
            revert: () => {
                this.dependencies.translation.updateTranslationMap(
                    iframeEl,
                    originalLink,
                    "data-oe-translatable-link"
                );
            },
        });
    }

    saveDocument(editingElement, newFileEl) {
        const fileLinkEl = editingElement.querySelector("a.o_editable_attribute");
        const newFileLinkEl = newFileEl.querySelector("a");
        const originalLink = fileLinkEl.getAttribute("href");
        const newLink = newFileLinkEl.getAttribute("href");
        fileLinkEl.href = newLink;
        editingElement.querySelector(".o_file_image").title =
            newFileEl.querySelector(".o_file_image").title;
        fileLinkEl.classList.add("oe_translated");
        this.dependencies.history.applyCustomMutation({
            apply: () => {
                this.dependencies.translation.updateTranslationMap(
                    fileLinkEl,
                    newLink,
                    "data-oe-translatable-link"
                );
            },
            revert: () => {
                this.dependencies.translation.updateTranslationMap(
                    fileLinkEl,
                    originalLink,
                    "data-oe-translatable-link"
                );
            },
        });
    }
}

registry.category("translation-plugins").add(MediaTranslationPlugin.id, MediaTranslationPlugin);

export class TranslateMediaSrcAction extends BuilderAction {
    static id = "translateMediaSrc";
    static dependencies = ["mediaTranslation"];

    async apply({ editingElement, params: { mainParam: mediaType } }) {
        await this.dependencies.mediaTranslation.translateMedia(editingElement, mediaType);
    }
}
