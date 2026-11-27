sap.ui.define(["sap/ui/core/UIComponent"], (UIComponent) => {
	"use strict";

	return UIComponent.extend("demo.products.Component", {
		metadata: { manifest: "json", interfaces: ["sap.ui.core.IAsyncContentCreation"] }
	});
});
