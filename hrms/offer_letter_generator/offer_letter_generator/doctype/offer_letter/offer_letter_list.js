frappe.listview_settings["Offer Letter"] = {
	add_fields: ["status"],
	get_indicator: function (doc) {
		if (doc.status === "Sent") {
			return [__("Sent"), "green", "status,=,Sent"];
		}
		return [__("Pending"), "orange", "status,=,Pending"];
	},
	onload: function (listview) {
		listview.page.add_actions_menu_item(__("Download PDFs (ZIP)"), function () {
			const names = listview.get_checked_items(true);
			if (!names.length) {
				frappe.msgprint(__("Select at least one Offer Letter."));
				return;
			}
			const url =
				"/api/method/offer_letter_generator.offer_letter_generator.doctype.offer_letter.offer_letter.download_offer_letters_zip" +
				"?names=" + encodeURIComponent(JSON.stringify(names));
			window.open(url);
		});

		listview.page.add_actions_menu_item(__("Send Emails"), function () {
			const names = listview.get_checked_items(true);
			if (!names.length) {
				frappe.msgprint(__("Select at least one Offer Letter."));
				return;
			}
			frappe.confirm(__("Send offer letter emails to {0} candidate(s)?", [names.length]), function () {
				frappe.call({
					method:
						"offer_letter_generator.offer_letter_generator.doctype.offer_letter.offer_letter.send_offer_letter_emails",
					args: { names: names },
					freeze: true,
					freeze_message: __("Sending emails..."),
					callback: function () {
						frappe.show_alert({ message: __("Emails queued."), indicator: "green" });
						listview.refresh();
					},
				});
			});
		});
	},
};
