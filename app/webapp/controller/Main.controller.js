sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/m/MessageToast",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator"
], (Controller, MessageToast, Filter, FilterOperator) => {
	"use strict";

	return Controller.extend("demo.products.controller.Main", {
		formatTitle(text, count) {
			return text?.replace("{0}", count ?? 0);
		},

		_text(key, args) {
			return this.getOwnerComponent().getModel("i18n").getResourceBundle().getText(key, args);
		},

		_model() {
			return this.getView().getModel();
		},

		// the counter in the table title follows the search
		onUpdateFinished(event) {
			this._model().setProperty("/count", event.getParameter("total"));
		},

		onSearch(event) {
			const query = event.getParameter("newValue");
			const filters = query ? [new Filter("name", FilterOperator.Contains, query)] : [];
			this.byId("table").getBinding("items").filter(filters);
		},

		async onAdd() {
			this._model().setProperty("/draft", { name: "", category: "Laptops", price: "", nameState: "None" });
			this._addDialog ??= await this.loadFragment({ name: "demo.products.fragment.AddDialog" });
			this._addDialog.open();
		},

		onSave() {
			const model = this._model();
			const { name, category, price } = model.getProperty("/draft");
			if (!name.trim()) {
				model.setProperty("/draft/nameState", "Error");
				return;
			}
			model.setProperty("/products", [...model.getProperty("/products"),
				{ name, category, price: Number(price) || 0, status: "In stock" }]);
			this._addDialog.close();
			MessageToast.show(this._text("added", [name]));
		},

		onCancel() {
			this._addDialog.close();
		},

		async onDelete(event) {
			this._toDelete = event.getSource().getBindingContext().getObject();
			this._deleteDialog ??= await this.loadFragment({ name: "demo.products.fragment.DeleteDialog" });
			this.byId("deleteQuestion").setText(this._text("deleteQuestion", [this._toDelete.name]));
			this._deleteDialog.open();
		},

		onConfirmDelete() {
			const model = this._model();
			const { name } = this._toDelete;
			model.setProperty("/products", model.getProperty("/products").filter((p) => p !== this._toDelete));
			this._deleteDialog.close();
			MessageToast.show(this._text("deleted", [name]));
		},

		onCancelDelete() {
			this._deleteDialog.close();
		}
	});
});
