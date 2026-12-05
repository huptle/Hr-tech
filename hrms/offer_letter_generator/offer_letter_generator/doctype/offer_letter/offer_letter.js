frappe.ui.form.on("Offer Letter", {
	refresh: function (frm) {
		if (!frm.is_new() && frm.doc.email) {
			frm.add_custom_button(__("Send Email"), function () {
				frappe.confirm(__("Send this offer letter to {0}?", [frm.doc.email]), function () {
					frappe.call({
						method:
							"offer_letter_generator.offer_letter_generator.doctype.offer_letter.offer_letter.send_offer_letter_emails",
						args: { names: [frm.doc.name] },
						freeze: true,
						freeze_message: __("Sending..."),
						callback: function () {
							frappe.show_alert({ message: __("Email queued."), indicator: "green" });
							frm.reload_doc();
						},
					});
				});
			});
		}
	},
});
