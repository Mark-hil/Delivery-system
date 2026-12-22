import { PolicyAcceptance } from "@/types";

export type PolicyRole = "customer" | "rider";

export interface PolicyDocument {
  id: "customer-policy" | "rider-policy" | "privacy";
  title: string;
  version: string;
  effectiveDate: string;
  sections: { heading: string; text: string }[];
}

export const POLICY_DOCUMENTS: Record<PolicyRole | "privacy", PolicyDocument> = {
  customer: {
    id: "customer-policy",
    title: "Customer Terms & Delivery Policy",
    version: "1.1",
    effectiveDate: "22 December 2026",
    sections: [
      {
        heading: "1. About these terms",
        text: "These Customer Terms and Delivery Policy govern your access to and use of SwiftSend's customer app, website, delivery booking tools, and related services. In these terms, “SwiftSend”, “we”, “us”, and “our” refer to the SwiftSend service operator; “you” means the person who creates an account or requests a delivery. By creating an account, placing a booking, or continuing to use the service after being shown these terms, you agree to follow them. The Privacy Policy explains how personal information is handled and forms part of the information provided to you when you register.",
      },
      {
        heading: "2. Eligibility and your account",
        text: "You must be legally capable of entering into an agreement and provide information that is accurate, complete, and kept up to date. An account is for the registered person only. Keep your password, one-time codes, and devices secure; do not share access or allow another person to use your identity. Tell us promptly if you suspect unauthorised access, account takeover, or inaccurate account activity. We may ask you to verify your identity or contact details, and may restrict access while a security concern is investigated. You are responsible for activity carried out through your account unless applicable law says otherwise.",
      },
      {
        heading: "3. Booking a delivery",
        text: "Before confirming a booking, check the pickup and destination addresses, contact details, package description, selected vehicle, delivery instructions, schedule, and displayed price. Provide information that lets the rider safely locate the pickup and complete delivery. You must have authority to send the item and must not use SwiftSend to transport anything on behalf of another person without permission. A booking request is not confirmed until the app shows that it has been accepted or otherwise confirmed. Estimated arrival times and route information are estimates, not guarantees; traffic, weather, road conditions, access restrictions, and other events can cause delays.",
      },
      {
        heading: "4. Items we will not carry",
        text: "You must not request the carriage of an item that is illegal to possess, sell, or transport; weapons, ammunition, explosives, flammable or toxic substances; controlled drugs; stolen property; live animals; human remains; cash, negotiable instruments, or unusually valuable items unless expressly authorised; or any item that could injure a person, damage property, contaminate other goods, or breach a carrier or payment-provider rule. You must also comply with applicable Ghanaian laws and regulations. We may refuse, stop, or report a delivery where we reasonably suspect a prohibited item or unlawful activity. Do not conceal an item's contents or misdescribe its size, weight, value, fragility, or handling needs.",
      },
      {
        heading: "5. Packaging and handover",
        text: "Pack items securely, appropriately for the selected vehicle and expected journey, and in a way that prevents leakage, breakage, tampering, or injury. The rider may refuse an unsafe, inadequately packaged, oversized, overweight, or materially misdescribed package. Be available at the pickup point, identify the correct rider using the in-app details, and hand the package directly to that rider. Do not ask a rider to carry out an unlawful, dangerous, or materially different task from the booking. You are responsible for providing access instructions and any necessary lawful permissions for pickup or delivery locations.",
      },
      {
        heading: "6. Delivery, recipient and proof",
        text: "You must provide a reachable recipient or clear delivery instructions. The recipient may be asked to provide a delivery code, signature, name, or other in-app proof. Keep any delivery code private and share it only with the intended rider at the appropriate point in the delivery. Do not ask the rider to leave a package in an unsafe or unauthorised location. Where a recipient cannot be reached or the address is inaccessible, the rider may contact you and follow the in-app return, redelivery, or support instructions. The delivery record and proof shown in the app may be used to investigate a dispute.",
      },
      {
        heading: "7. Pricing, payment and receipts",
        text: "The price presented for a booking may include a base fare, distance or vehicle charge, service fee, applicable surge or other disclosed charge, and any tax or discount shown at checkout. Prices may change before you confirm a booking; the amount displayed at confirmation is the amount applicable to that booking, subject to a disclosed adjustment for a material change requested by you or an unavoidable change handled through the app. Payment is processed using the payment method made available in the service, which may be operated by a third-party provider under that provider's terms. You authorise the applicable charge when confirming the booking. Keep receipts and contact support promptly about an unfamiliar charge. A payment provider may separately process or retain payment details.",
      },
      {
        heading: "8. Changes, cancellations and refunds",
        text: "You may request a change or cancellation through the app where that option is available. A change is not effective until confirmed in the app. A cancellation fee or other charge may apply where it is disclosed before you confirm or where a rider has already travelled, waited, or started the service. Refund eligibility depends on the circumstances, the payment status, and the cancellation or refund information displayed in the app. If a delivery is incomplete, duplicated, charged incorrectly, or affected by a service problem, contact support with the booking reference and relevant details. We will review the available trip, payment, and communications records and notify you of the outcome. Nothing in this policy limits mandatory consumer rights.",
      },
      {
        heading: "9. Your conduct and safety",
        text: "Treat riders, support staff, and other users respectfully. Harassment, threats, discrimination, violence, stalking, fraud, coercion, or unsafe instructions are not permitted. Do not ask a rider to speed, break traffic rules, carry a prohibited item, share another person's private information, or perform work outside the confirmed delivery. Follow reasonable safety instructions at pickup and delivery. Contact SwiftSend support promptly to report suspected misconduct, a safety risk, damage, loss, or a serious delay. If there is immediate danger, contact the appropriate emergency services first; app support is not an emergency-response service.",
      },
      {
        heading: "10. Reviews, messages and service communications",
        text: "You may receive booking updates, verification requests, receipts, important service notices, and support communications by in-app message, email, SMS, or phone using the details in your account. Some communications are necessary to operate your account and cannot be switched off while you use the service. Optional promotional messages can be managed using the preference or unsubscribe controls provided. Ratings and feedback must be honest, relevant, and free of private information, abusive content, threats, or unlawful material. We may remove content or restrict messaging that breaches these terms or creates a risk to users.",
      },
      {
        heading: "11. Service availability and third parties",
        text: "We aim to keep SwiftSend available and reliable, but do not guarantee uninterrupted access, a particular delivery time, or that a rider will always be available in every area. We may temporarily suspend, limit, update, or discontinue a feature for maintenance, security, legal, operational, or safety reasons. The service may use third-party maps, telecommunications, hosting, identity, or payment services. Those services may be subject to their own terms and availability, and a failure outside our reasonable control can affect the delivery experience.",
      },
      {
        heading: "12. Complaints and disputed deliveries",
        text: "Raise a delivery, conduct, or payment concern as soon as reasonably possible through in-app support or by emailing support@swiftsend.app. Include your booking or payment reference, a clear description of what happened, and evidence that you are entitled to share. Do not publish another person's identity documents, phone number, precise location, or other sensitive information in a public review. We may contact you, the rider, the recipient, or a relevant service provider and review trip status, timestamps, communications, delivery proof, and payment records to assess the issue. We will handle complaints fairly and in accordance with applicable law.",
      },
      {
        heading: "13. Account restrictions and termination",
        text: "We may warn you, limit a feature, suspend, or close an account where we reasonably believe there has been a breach of these terms, fraud, abuse, a safety or security risk, non-payment, unlawful activity, or a legal requirement to act. Where practicable, we will explain the reason and provide a way to contact support or request a review. We may preserve information needed to resolve a dispute, protect users, comply with law, or enforce these terms after account closure. You may stop using the service and request account closure through support, subject to outstanding bookings, payments, legal obligations, and records we are permitted or required to retain.",
      },
      {
        heading: "14. Responsibility and limitations",
        text: "You are responsible for accurate booking information, lawful ownership or authority to send a package, safe packaging, and compliance with these terms. To the extent allowed by law, SwiftSend is not responsible for loss caused by incorrect information you provide, a prohibited or inadequately packed item, a recipient you designate, your breach of these terms, or an event outside our reasonable control. We do not exclude or limit any liability, remedy, or consumer protection that cannot lawfully be excluded or limited. Nothing in this section changes rights you may have under applicable law.",
      },
      {
        heading: "15. Changes to these terms",
        text: "We may revise these terms to reflect changes to the service, safety practices, law, or operational requirements. The current version and effective date will be displayed in the app. If a change materially affects your rights or obligations, we will provide notice where reasonably practicable and request renewed acceptance when required. Continuing to use the service after a notified change takes effect means you accept the revised terms, except where applicable law requires a different process. If you do not accept a material change, you should stop using the affected service and contact support about your account.",
      },
      {
        heading: "16. Governing law and contact",
        text: "These terms are governed by the laws of Ghana, subject to any mandatory rights or rules that apply to you. Disputes should first be raised with SwiftSend support so we can attempt to resolve them; this does not prevent you from contacting a regulator or using any legal remedy available to you. For help with these terms, a delivery, or your account, contact support@swiftsend.app. This policy is a service document and does not replace independent legal advice.",
      },
    ],
  },
  rider: {
    id: "rider-policy",
    title: "Rider Terms & Operating Policy",
    version: "1.1",
    effectiveDate: "22 December 2026",
    sections: [
      {
        heading: "1. Scope and rider relationship",
        text: "These Rider Terms and Operating Policy apply when you register or use SwiftSend as a rider, including accepting delivery requests through the rider app. They explain the standards required to access the platform and complete deliveries. The platform connects customers with riders and provides tools to arrange and record delivery services. The intended relationship and any classification of your work remain subject to applicable law and the actual circumstances; these terms do not remove rights that cannot lawfully be waived. You must review the terms and Privacy Policy before registering and whenever we notify you of a material update.",
      },
      {
        heading: "2. Eligibility and accurate information",
        text: "You must be legally eligible to ride and provide delivery services in each area where you operate. Provide your true name, current contact details, vehicle information, and any other information requested for account or safety checks. You must promptly update information that changes. Your rider account is personal and must not be lent, sold, shared, or operated by another person. Do not allow another person to accept jobs or complete deliveries using your account, credentials, identity, vehicle details, or verification materials. We may verify information with documents, checks, or service providers where lawful and relevant to rider safety or platform integrity.",
      },
      {
        heading: "3. Identity, face and document verification",
        text: "Before being approved and when reasonably requested later, you must submit clear, genuine, current documents required for your role and vehicle, including the front and back of your accepted national identity document, a valid driving licence for the vehicle class, and current vehicle insurance. We may also request vehicle registration, roadworthiness evidence, permits, or other documents required by law or operational safety. You must provide a live or recent selfie where requested to help confirm that the account holder matches the identity submitted. A selfie or uploaded document is evidence for review; uploading it does not itself mean it has passed verification. Do not alter, forge, conceal, or submit another person's document. Approval may be withheld, limited, or withdrawn while a document is missing, expired, unreadable, inconsistent, or under review.",
      },
      {
        heading: "4. Vehicle, equipment and readiness",
        text: "Use only a vehicle type declared on your approved account and keep it roadworthy, legally registered, properly maintained, and suitable for the delivery offered. You are responsible for any safety equipment and protective clothing required by law or appropriate to the conditions. Keep your phone charged and securely mounted or stored so that app use does not distract you while riding. Do not carry more than the vehicle's safe or lawful capacity. Do not use a vehicle that is unsafe, uninsured, unlicensed, or materially different from the one recorded on your account. Notify SwiftSend if your vehicle is damaged, replaced, or no longer eligible for service.",
      },
      {
        heading: "5. Receiving and accepting requests",
        text: "Review the available request details before accepting. Accept only work you can perform safely and lawfully with your approved vehicle and equipment. Once you accept, proceed to the pickup without unreasonable delay, keep the app status accurate, and contact the customer or support if you encounter a material issue. Do not accept requests you do not intend to complete, manipulate your location to obtain requests, or repeatedly accept and cancel work to disrupt service. If you cannot complete an accepted job, use the in-app process and promptly explain the reason so that the customer and support team can respond.",
      },
      {
        heading: "6. Pickup, custody and package handling",
        text: "At pickup, confirm that you are collecting the package for the correct booking and follow reasonable in-app verification steps. Do not open, inspect beyond what is necessary to identify an obvious safety hazard, use, keep, damage, substitute, or transfer a customer's package to an unauthorised person. Protect the package from weather, theft, contamination, and avoidable damage during transport. If a package appears prohibited, unsafe, leaking, improperly packed, or materially different from the booking, do not proceed; move to a safe place and contact support for instructions. Do not collect cash or additional fees unless the booking explicitly authorises it.",
      },
      {
        heading: "7. Delivery completion and proof",
        text: "Travel to the approved destination and follow the customer's lawful instructions and the app's delivery flow. Do not use a delivery code, signature, photograph, or other proof unless the delivery has actually been completed in the manner recorded. Keep delivery evidence relevant, accurate, and limited to what is needed; avoid capturing bystanders, private interiors, identity documents, or unrelated personal information. If the recipient is unavailable or the destination is inaccessible, contact the customer or support and follow the in-app return or redelivery instructions. Never mark a delivery complete merely to improve performance or trigger payment.",
      },
      {
        heading: "8. Road safety and lawful conduct",
        text: "Obey Ghanaian traffic laws, speed limits, road signs, licensing requirements, and lawful directions from authorities. Ride defensively, wear required protective equipment, and never use a phone in a way that distracts you while moving. Do not ride under the influence of alcohol, drugs, medication that makes riding unsafe, or while fatigued or medically unfit. Do not carry passengers or unauthorised cargo during a delivery if doing so could breach law, insurance, or safety requirements. Do not harass, discriminate against, threaten, assault, stalk, or retaliate against a customer, recipient, member of the public, or SwiftSend staff. Safety takes priority over delivery time or earnings.",
      },
      {
        heading: "9. Earnings, fees and withdrawals",
        text: "The rider app will show available fare, commission, incentives, adjustments, and withdrawal information as applicable to a job or account. The rates and rules displayed for the relevant service period apply, subject to any correction required for an error, fraud, refund, or lawful adjustment. A payout may be delayed or reviewed where the underlying trip, payment, identity, or account activity requires verification. Check your earnings history and raise a discrepancy through support with the relevant trip or payout reference. Do not make false claims, create fictitious trips, collude to manipulate incentives, or interfere with payment or trip records. Tax and other reporting obligations that apply to you remain your responsibility unless law provides otherwise.",
      },
      {
        heading: "10. Insurance, costs and responsibility",
        text: "You must maintain insurance and any permits or vehicle cover legally required for your vehicle and the type of work you perform, and provide evidence when requested. Do not assume a SwiftSend platform feature provides personal accident, vehicle, cargo, health, or third-party insurance unless we have expressly confirmed such cover in writing. You are responsible for your vehicle, fuel, data, equipment, maintenance, fines, and other operating costs, except where applicable law or an express written arrangement says otherwise. Tell SwiftSend and the appropriate authorities or insurer promptly about an accident, injury, theft, damage, or claim connected with a delivery.",
      },
      {
        heading: "11. Customer information and confidentiality",
        text: "Use customer names, phone numbers, addresses, package details, and location information only to complete the assigned delivery, communicate about it, or address a legitimate safety or support issue. Do not retain, copy, sell, publish, or use these details for personal contact, marketing, solicitation, or any unrelated purpose. Do not share screenshots, photos, delivery details, or customer data on social media or with unauthorised people. Delete or stop using information when it is no longer needed for the delivery, subject to any lawful reporting or dispute requirement. Your access to customer data is limited and may be logged or reviewed for safety and compliance.",
      },
      {
        heading: "12. Location, app use and monitoring",
        text: "When you are using rider features, SwiftSend may process device and location information to show nearby requests, support navigation, record job progress, provide customer updates, investigate a reported incident, and protect platform integrity. Location permissions and availability may depend on your device settings and the app's operation. Do not falsify GPS, use automation to simulate activity, tamper with the app, bypass security controls, or interfere with another rider's account. Monitoring is limited by the Privacy Policy and applicable law. If you disable a permission essential to an active service, some rider features may not work or you may be unable to accept requests.",
      },
      {
        heading: "13. SOS and emergency situations",
        text: "The in-app SOS feature is intended to help record an alert and share available account and location information with SwiftSend safety support. Location may be unavailable, delayed, or inaccurate, and an alert may fail if your device, network, or service is unavailable. The feature is not a substitute for emergency services and does not guarantee that help will arrive. If you or another person is in immediate danger, contact the appropriate emergency service directly as soon as it is safe to do so. Use SOS honestly for a genuine safety concern. Do not submit false alerts, and report a serious accident or incident to emergency services and SwiftSend when safe.",
      },
      {
        heading: "14. Complaints, incidents and cooperation",
        text: "Report accidents, injury, threats, suspected crime, lost or damaged packages, privacy incidents, and serious customer disputes promptly through the app or support@swiftsend.app. If there is immediate danger, contact emergency services first. Preserve relevant records and do not alter or destroy evidence. We may ask you to provide an explanation, trip details, or documents and to cooperate with a reasonable safety or fraud investigation. We will handle reports as fairly as possible and may share relevant information with affected users, insurers, professional advisers, or authorities where necessary and lawful.",
      },
      {
        heading: "15. Ratings, service quality and prohibited conduct",
        text: "Complete accepted work professionally, communicate respectfully, and keep app statuses and delivery proof truthful. Prohibited conduct includes fraud, theft, collusion, discrimination, harassment, threats, violence, unauthorised charges, deliberate damage, solicitation using customer data, document falsification, account sharing, GPS spoofing, and attempts to bypass verification or platform controls. Customer ratings and complaints may be considered alongside other evidence; a rating alone does not determine a safety or account decision. We may review account activity to protect users, customers, riders, and the platform.",
      },
      {
        heading: "16. Reviews, suspension and appeals",
        text: "SwiftSend may request new documents, pause access to requests, suspend an account, or end platform access if documents expire, verification fails, a serious complaint is received, or we reasonably identify a safety, legal, fraud, security, or terms concern. Where practicable, we will explain the action and provide a channel to submit information or request review. Temporary restrictions may be necessary before a full review where there is an urgent risk. Decisions will be reviewed in light of available evidence and applicable law. You may contact support@swiftsend.app to ask about a decision, correct inaccurate information, or provide relevant context.",
      },
      {
        heading: "17. Service availability and liability",
        text: "Access to requests depends on rider eligibility, demand, service coverage, network and device availability, and operational conditions. We do not guarantee a minimum number of jobs, earnings, uninterrupted access, or a particular outcome from an investigation. To the extent permitted by law, each party is responsible for loss caused by its own breach, negligence, unlawful conduct, or failure to take reasonable care. Nothing in these terms excludes or limits liability or worker protections that cannot lawfully be excluded or limited. SwiftSend may update or temporarily suspend features for maintenance, legal, operational, or safety reasons.",
      },
      {
        heading: "18. Changes, termination and account closure",
        text: "We may update these terms to reflect changes in law, safety requirements, or platform operations. The current version and effective date will be shown in the app, and we will provide notice or request renewed acceptance where required. You may stop using the rider service and contact support to close your account, subject to open deliveries, pending payments, investigations, and records we must retain. Clauses concerning confidentiality, payment reconciliation, investigations, legal compliance, and information retention continue to apply as needed after account closure.",
      },
      {
        heading: "19. Governing law and contact",
        text: "These terms are governed by the laws of Ghana, subject to mandatory legal protections and processes that apply to you. We encourage you to raise concerns first with SwiftSend support, without limiting your right to contact a regulator, insurer, or other authority or to use any legal remedy available. For rider support, document review questions, or an appeal, email support@swiftsend.app. This policy is a platform document and is not a substitute for independent legal, tax, employment, insurance, or road-safety advice.",
      },
    ],
  },
  privacy: {
    id: "privacy",
    title: "Privacy Policy",
    version: "1.1",
    effectiveDate: "22 December 2026",
    sections: [
      {
        heading: "1. Who we are and who this policy covers",
        text: "This Privacy Policy describes how SwiftSend handles personal information when customers, riders, recipients, and visitors use our apps, website, delivery services, or support channels. “Personal information” means information that identifies or could reasonably be linked to a person. References to “we”, “us”, and “our” mean the SwiftSend service operator. If you use SwiftSend on behalf of another person, you must have authority to provide their information and should make this policy available to them. This document should be read with the customer or rider terms relevant to your account.",
      },
      {
        heading: "2. Information we collect",
        text: "Depending on how you use SwiftSend, we may collect account information such as your name, phone number, email address, login and account identifiers; booking information such as pickup and destination, recipient details, package description, delivery instructions, trip status, timestamps, proof of delivery, and support messages; and transaction information such as amount, payment status, refund, payout, and payment reference. We may also collect device, app, browser, network, diagnostic, security, and preference information. We do not intend to collect information that is unrelated to operating, securing, or supporting the service.",
      },
      {
        heading: "3. Rider identity, images and documents",
        text: "Rider registration and ongoing safety checks may involve national identity documents, driving licence details, vehicle registration or insurance evidence, face photographs or selfies, vehicle and plate information, verification outcomes, and document expiry dates. This information is used to confirm account eligibility, check that the rider and submitted identity correspond, help protect customers and riders, manage document renewals, investigate incidents, and meet legal or insurance requirements. These materials can be sensitive. Access is restricted to authorised personnel and relevant verification providers who need it for those purposes. Uploading an image does not mean an automated biometric match has been performed or that the document is approved.",
      },
      {
        heading: "4. Location and trip information",
        text: "When location features are enabled, we may receive a rider's location while rider services are in use, and may process pickup, destination, route, and delivery status information to find nearby requests, support navigation, provide progress updates, calculate or review a fare, confirm trip events, and investigate a safety or service issue. Location precision and availability depend on the device, permission settings, connectivity, and app state. Customers may provide location details for a delivery even if they do not enable device location. You can manage device location permissions, but some location-dependent features may then be unavailable.",
      },
      {
        heading: "5. How we use information",
        text: "We use information to create and administer accounts; match and coordinate customers, riders, and deliveries; communicate booking, identity, payment, safety, and service updates; process charges, refunds, and rider payouts; verify identity, vehicle, and required documents; provide customer support and resolve complaints; detect, prevent, and investigate fraud, abuse, security incidents, and unlawful activity; maintain, troubleshoot, measure, and improve the service; enforce our terms; and comply with legal obligations or protect the rights, safety, and property of users and the public. We do not use information for a purpose incompatible with the context in which it was collected unless permitted by law or explained to you.",
      },
      {
        heading: "6. Legal grounds and choices",
        text: "Where applicable, we process information because it is needed to provide a service you request or administer your account; to meet a legal or regulatory obligation; to protect a person's vital interests or the public; for a legitimate operational, safety, fraud-prevention, or security interest that is not overridden by your rights; or because you have given consent where consent is the appropriate legal ground. You may withdraw consent where processing relies on consent, though this will not affect processing already carried out or processing that has another lawful ground. Some information is necessary to create an account or complete a delivery; if you do not provide it, the relevant service may not be available.",
      },
      {
        heading: "7. How information is shared",
        text: "We share only information relevant to the purpose with: the customer and assigned rider to arrange, contact, and complete a delivery; a recipient where necessary to complete the drop-off; payment, hosting, mapping, communications, identity verification, customer support, analytics, and security providers that support the service; professional advisers, insurers, or auditors where needed; and law enforcement, regulators, courts, or other parties when disclosure is required by law, necessary to protect people or rights, or needed to investigate suspected fraud or serious harm. We may also share information as part of a business reorganisation or transfer, subject to appropriate safeguards. We do not sell personal information as a data-broker product.",
      },
      {
        heading: "8. Service providers and international processing",
        text: "Some service providers may process information on our behalf or store it in a country other than Ghana. Where information is transferred or accessed across borders, we will take steps required by applicable data-protection law and use appropriate contractual, technical, or organisational safeguards. A provider may also process limited information under its own privacy terms when it independently provides a service, such as a payment method you choose. We aim to use providers that protect information and restrict their use to the service they provide, but no internet transmission or storage method can be guaranteed completely secure.",
      },
      {
        heading: "9. How long we keep information",
        text: "We keep personal information only for as long as reasonably necessary for the purposes described in this policy, including providing the service, maintaining account and transaction records, handling complaints or disputes, meeting legal, tax, insurance, and accounting requirements, preventing fraud, and establishing or defending legal claims. Retention periods vary by data type, legal requirements, and whether an account or matter remains active. When information is no longer needed, we will delete it, anonymise it, or securely restrict access where appropriate. Some records may remain in backups for a limited period or be retained where law requires.",
      },
      {
        heading: "10. Security and confidentiality",
        text: "We use reasonable administrative, technical, and organisational safeguards designed to protect personal information against unauthorised access, loss, alteration, disclosure, or misuse. These measures may include access restrictions, authentication, secure transmission, staff procedures, and monitoring for suspicious activity. No safeguard is perfect, and we cannot promise that an account, device, network, or transmission will never be compromised. You should use a unique password, protect one-time codes and devices, avoid sharing account access, and notify us promptly if you suspect an account or information has been exposed.",
      },
      {
        heading: "11. Your rights and requests",
        text: "Subject to applicable law, you may ask to know whether we hold personal information about you, request access to it, ask us to correct information that is inaccurate or incomplete, object to or seek restriction of certain processing, request deletion where we are not required or entitled to retain the information, or withdraw consent where consent is the basis for processing. You may also have rights to complain to the relevant data-protection authority. We may need to verify your identity and clarify the request before responding. We may decline or limit a request where the law allows or requires us to do so and will explain this where appropriate.",
      },
      {
        heading: "12. Cookies, storage and analytics",
        text: "The website or app may use local storage, cookies, or similar technologies to keep you signed in, remember settings, protect sessions, support app functions, and understand reliability or usage. Essential storage is needed for some features to work. Where non-essential analytics or preference technologies are used, we will provide choices or notices as required by law. You can manage cookies and site storage through your browser or device, but clearing or blocking them may sign you out or prevent certain features from working. Device and diagnostic information may also be generated automatically when the app is used.",
      },
      {
        heading: "13. Messages and marketing preferences",
        text: "We may send service messages about account security, bookings, delivery progress, payments, document status, support cases, and material policy updates. These operational messages are part of providing the service. Where we send optional promotional messages, you can use the unsubscribe instructions or account preferences provided. Even if you opt out of promotions, we may still send non-promotional messages necessary for your account, a transaction, safety, or legal compliance. We may retain a record of your communication choices so we can respect them.",
      },
      {
        heading: "14. Children",
        text: "SwiftSend accounts and rider services are not intended for children who are not legally able to enter into the relevant service arrangement. We do not knowingly seek personal information directly from children for account creation. If you believe a child has provided personal information without appropriate authority, contact us so we can assess the request and take appropriate action consistent with applicable law. A customer arranging delivery for another person must ensure they are authorised to provide any recipient information submitted.",
      },
      {
        heading: "15. Third-party services and links",
        text: "The app may link to or use third-party websites, payment services, maps, telecommunications networks, or other services. Their availability and privacy practices are controlled by those providers, not this policy. Review the provider's privacy information before using a third-party service or submitting information directly to it. A payment provider may collect payment credentials directly; SwiftSend may receive a transaction token, reference, status, or limited payment details needed to confirm and support the transaction.",
      },
      {
        heading: "16. Data protection in Ghana",
        text: "We aim to handle personal information in accordance with applicable Ghanaian data-protection requirements, including the Data Protection Act, 2012 (Act 843), as applicable. You may contact the Data Protection Commission of Ghana for information about its role and complaint process. This policy is a general explanation and does not limit any right or obligation provided by applicable law. If a provision of this policy conflicts with a mandatory legal requirement, the mandatory requirement will apply.",
      },
      {
        heading: "17. Contact and complaints",
        text: "For privacy questions, access or correction requests, concerns about rider identity documents or location data, or complaints about how information is handled, contact SwiftSend at support@swiftsend.app. Include your account email or phone number and a clear description of the request, but do not email passwords, one-time codes, or unnecessary identity-document copies. We may ask for proportionate information to verify that we are responding to the right person. You may also contact the relevant data-protection authority if you are not satisfied or have a right to do so.",
      },
      {
        heading: "18. Changes to this Privacy Policy",
        text: "We may update this policy when our services, data practices, providers, or legal requirements change. The latest version number and effective date will be shown in the app. If a change is material, we will provide notice where reasonably practicable and request renewed acknowledgement or consent if required by law. The version you accepted may be recorded with the date and time of acceptance for audit purposes. Please review this policy periodically, especially after an in-app notice.",
      },
    ],
  },
};

const ACCEPTANCE_KEY = "swiftsend:policyAcceptances";

function acceptanceMap(): Record<string, PolicyAcceptance[]> {
  try {
    const raw = localStorage.getItem(ACCEPTANCE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function recordPolicyAcceptances(userId: string, acceptances: PolicyAcceptance[]): void {
  const map = acceptanceMap();
  map[userId] = acceptances;
  try {
    localStorage.setItem(ACCEPTANCE_KEY, JSON.stringify(map));
  } catch {
    // The app can continue when browser storage is unavailable.
  }
}

export function getPolicyAcceptances(userId: string): PolicyAcceptance[] {
  return acceptanceMap()[userId] ?? [];
}

export function createPolicyAcceptance(document: PolicyDocument): PolicyAcceptance {
  return {
    documentId: document.id,
    title: document.title,
    version: document.version,
    acceptedAt: new Date().toISOString(),
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "Unknown",
  };
}
