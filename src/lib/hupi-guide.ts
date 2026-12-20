// NUI-42: the Huptle HR guide. General Indian HR and labour-law knowledge that every company on the platform shares,
// so Hupi can answer "what is POSH?" or "how is gratuity worked out?" when a company's own policies don't cover it.
// Stored as policies of the special company GUIDE_COMPANY and searched next to the asking user's own company.
// A company's own policy always comes first; the guide is general guidance, not legal advice.
// Checked on 20 Dec 2026. The four Labour Codes are in force since 21 Nov 2025; some central and state rules are
// still being notified, so review this text when they are. Bump GUIDE_VERSION after any change: Hupi re-reads it.
export const GUIDE_COMPANY = "__huptle_guide__";
export const GUIDE_VERSION = "2026-12-20";

export const GUIDE: { title: string; body: string }[] = [
  {
    title: "Huptle HR guide: workplace law",
    body: `## 1. Prevention of sexual harassment (POSH)
1.1 The Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013, known as the POSH Act, applies to every workplace in India. Many companies' own policies extend the same protection to employees of every gender.
1.2 Sexual harassment means unwelcome physical contact or advances, a demand or request for sexual favours, sexually coloured remarks, showing pornography, or any other unwelcome physical, verbal or non-verbal conduct of a sexual nature.
1.3 Every employer with 10 or more employees must set up an Internal Committee (IC). A senior woman employee leads it, at least half its members are women, and one member comes from outside, such as an NGO.
1.4 A complaint is made in writing to the Internal Committee within 3 months of the incident, or of the last incident. The committee can extend this by up to 3 more months for good reasons.
1.5 The Internal Committee must finish its inquiry within 90 days, and the employer must act on its recommendations within 60 days.
1.6 The identity of the complainant, the respondent and witnesses, and everything in the inquiry, must be kept confidential.
1.7 The employer must display the Internal Committee's details and the consequences of harassment, run awareness sessions, and include the number of cases in its annual report.
1.8 A workplace with fewer than 10 employees has no Internal Committee; complaints go to the Local Committee set up by the District Officer.
1.9 In Huptle you can raise a confidential HR ticket, or contact your company's Internal Committee directly.

## 2. Working hours and overtime
2.1 Under the Occupational Safety, Health and Working Conditions Code, normal working time is up to 8 hours a day and 48 hours a week, with rest intervals.
2.2 Overtime beyond normal hours is paid at twice the ordinary rate of wages, under the Code on Wages.
2.3 The company's own policy sets office hours, shifts and how overtime is approved.`,
  },
  {
    title: "Huptle HR guide: pay and benefits",
    body: `## 1. Provident Fund (PF)
1.1 The Employees' Provident Fund is a retirement savings scheme run by EPFO. The employee contributes 12% of basic wages (basic pay plus dearness allowance) every month, and the employer contributes 12% too.
1.2 Of the employer's 12%, 8.33% goes to the Employees' Pension Scheme (on wages up to Rs 15,000 a month) and the rest goes to the employee's PF account.
1.3 Contributions can be limited to a wage ceiling of Rs 15,000 a month, which makes Rs 1,800 a month each from employee and employer, unless the company contributes on full basic wages.
1.4 The UAN (Universal Account Number) stays with the employee across jobs; on a job change the PF balance is transferred to the new employer's account.
1.5 Rules for withdrawing PF are set by EPFO and change from time to time; check the EPFO portal or ask HR.

## 2. Employees' State Insurance (ESI)
2.1 ESI gives medical care and cash benefits during sickness, maternity and injury at work.
2.2 It applies to employees earning up to Rs 21,000 a month in gross wages. The employee contributes 0.75% of wages and the employer 3.25%.

## 3. Gratuity
3.1 Gratuity is a lump sum paid when employment ends, now under the Code on Social Security, 2020, which replaced the Payment of Gratuity Act.
3.2 A permanent employee qualifies after 5 years of continuous service; a fixed-term employee after 1 year. On death or disablement, the service condition does not apply.
3.3 Gratuity = 15/26 x last drawn wages (basic plus dearness allowance) x completed years of service. A part year of more than 6 months counts as a full year.
3.4 If allowances are more than 50% of total pay, the part above 50% is added to wages for this calculation.
3.5 Gratuity must be paid within 30 days of becoming due. Up to Rs 20 lakh is free of income tax for private-sector employees.

## 4. Pay terms
4.1 CTC (cost to company) is everything the employer spends on an employee in a year, including its PF and other contributions. Gross salary is pay before deductions. Take-home (net) pay is what reaches the bank after PF, professional tax, income tax and other deductions.
4.2 LOP (loss of pay) is a salary cut for days of unpaid absence. The company's policy sets how a day's pay is worked out.
4.3 Under the Code on Wages, wages must be at least half of total pay: allowances above 50% are added back into wages for PF and gratuity.
4.4 Professional tax is a state tax on employment, at most Rs 2,500 a year, deducted from salary. Not every state levies it.

## 5. Income tax on salary
5.1 The employer deducts income tax (TDS) from salary each month, based on the tax regime the employee chooses. The new tax regime is the default.
5.2 Form 16 is the employer's yearly certificate of salary paid and tax deducted, issued after the financial year ends, usually by 15 June. It is used to file the income tax return.
5.3 Form 26AS and the Annual Information Statement (AIS), on the income tax portal, show all tax credited against the employee's PAN.`,
  },
  {
    title: "Huptle HR guide: leave, joining and leaving",
    body: `## 1. Leave
1.1 Earned or privilege leave builds up with days worked and is meant for planned time off; it can usually be carried forward or encashed. Casual leave is a few days a year for short, unplanned needs and usually lapses at the end of the year. Sick leave is for illness.
1.2 State Shops and Establishments Acts set minimum leave for most offices. The company's own policy sets the actual numbers, which must not be below the law.

## 2. Maternity and paternity
2.1 A woman employee gets 26 weeks of paid maternity leave for each of her first two children, of which up to 8 weeks can be before the expected delivery, and 12 weeks from the third child.
2.2 She qualifies after working at least 80 days in the 12 months before the expected delivery date.
2.3 A woman who adopts a child below 3 months of age, or a commissioning mother, gets 12 weeks of paid leave.
2.4 Workplaces with 50 or more employees must provide a creche facility. Work from home after maternity leave can be agreed with the employer where the work allows.
2.5 There is no general law on paternity leave for private-sector employees; the company's policy decides it.

## 3. Probation and confirmation
3.1 Probation is the first months of a job when the employer assesses fit and performance. Its length, extension and the notice during probation are set in the appointment letter and company policy.

## 4. Notice period and buyout
4.1 The notice period is set by the appointment letter and company policy, often longer after confirmation and for senior grades.
4.2 Notice buyout means paying the employer the salary for the unserved notice days so the employee can leave early. The company may accept or refuse; the amount is usually recovered in the full and final settlement.

## 5. Full and final settlement
5.1 Full and final settlement is the closing account when employment ends: salary due, leave encashment where eligible, gratuity if eligible, bonus or incentives due, minus recoveries such as notice buyout or advances.
5.2 Under the Code on Wages, wages due must be paid within 2 working days of the last working day, whether the person resigned or was removed.
5.3 Gratuity, if eligible, is due within 30 days. The employer gives a relieving letter and an experience letter.`,
  },
];
