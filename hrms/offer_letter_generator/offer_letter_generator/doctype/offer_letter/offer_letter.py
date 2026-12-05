import json
import re
import zipfile
from io import BytesIO

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import formatdate, now_datetime


class OfferLetter(Document):
	def validate(self):
		if not self.salary or self.salary <= 0:
			frappe.throw(_("A valid salary greater than 0 is required."))
		self.set_missing_defaults()

	def set_missing_defaults(self):
		if self.company and self.hr_name and self.hr_title:
			return
		settings = frappe.get_cached_doc("Offer Letter Settings")
		if not self.company:
			self.company = settings.default_company
		if not self.hr_name:
			self.hr_name = settings.hr_name
		if not self.hr_title:
			self.hr_title = settings.hr_title

	def get_salutation(self):
		title = {"Male": "Mr.", "Female": "Ms."}.get(self.gender)
		return f"{title} {self.candidate_name}" if title else self.candidate_name

	def get_email_message(self):
		lines = [
			f"Dear {self.get_salutation()},",
			"",
			"Congratulations! Please find your offer letter attached.",
			"",
			f"Designation: {self.designation or '-'}",
			f"Department: {self.department or '-'}",
			f"Date of Joining: {formatdate(self.date_of_joining) if self.date_of_joining else '-'}",
			"",
			"Best regards,",
			self.hr_name or "HR Team",
			self.hr_title or "",
			self.company or "",
		]
		return "<br>".join(lines)


def _sanitize_filename(name):
	cleaned = re.sub(r"[^a-zA-Z0-9_\-\s]", "", name or "")
	cleaned = re.sub(r"\s+", "_", cleaned.strip())
	return cleaned or "candidate"


def _get_offer_letters(names):
	if isinstance(names, str):
		names = json.loads(names)
	if not names:
		frappe.throw(_("No offer letters selected."))
	return [frappe.get_doc("Offer Letter", name) for name in names]


@frappe.whitelist()
def download_offer_letters_zip(names):
	offer_letters = _get_offer_letters(names)

	buffer = BytesIO()
	with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
		for doc in offer_letters:
			pdf = frappe.get_print("Offer Letter", doc.name, print_format="Offer Letter", as_pdf=True)
			filename = f"Offer_Letter_{_sanitize_filename(doc.candidate_name)}.pdf"
			archive.writestr(filename, pdf)

	frappe.local.response.filename = "offer_letters.zip"
	frappe.local.response.filecontent = buffer.getvalue()
	frappe.local.response.type = "download"


@frappe.whitelist()
def send_offer_letter_emails(names):
	offer_letters = _get_offer_letters(names)
	skipped = []

	for doc in offer_letters:
		if not doc.email:
			skipped.append(doc.candidate_name)
			continue

		pdf = frappe.get_print("Offer Letter", doc.name, print_format="Offer Letter", as_pdf=True)
		filename = f"Offer_Letter_{_sanitize_filename(doc.candidate_name)}.pdf"

		frappe.enqueue(
			method=frappe.sendmail,
			queue="short",
			enqueue_after_commit=True,
			recipients=[doc.email],
			subject=f"Offer Letter - {doc.company} - {doc.candidate_name}",
			message=doc.get_email_message(),
			attachments=[{"fname": filename, "fcontent": pdf}],
			reference_doctype="Offer Letter",
			reference_name=doc.name,
		)
		doc.db_set("status", "Sent")
		doc.db_set("sent_on", now_datetime())

	if skipped:
		frappe.msgprint(_("Skipped (no email on file): {0}").format(", ".join(skipped)))
