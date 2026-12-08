# MCOMLinks / MCOMQLinks / Rotator — Complete Business, Admin, Customer and Account Manager/Agent Dashboard Storyline & Functional Requirements

> **Document type:** Canonical product narrative and functional requirements for the rebuild
> **Audience:** Developers, architects, QA, product and delivery leads
> **Platform:** MCOMLinks / MCOMQLinks / Rotator
> **Network owner:** 247GBS
> **Companion document:** [02-rebuild-context-roadmap-and-todo.md](./02-rebuild-context-roadmap-and-todo.md)

**Core principle:** 247GBS owns and controls the promotional rotators. Businesses, groups and brands participate by submitting offers and requesting promotional campaigns. Customers access and interact with the promotional content. Account Managers and Agents help businesses operate the system.

---

## Table of Contents

- [PART 1: Understanding the Entire System](#part-1-understanding-the-entire-system)
- [PART 2: Business Dashboard](#part-2-business-dashboard)
- [PART 3: Admin Dashboard](#part-3-admin-dashboard)
- [PART 4: Customer Dashboard](#part-4-customer-dashboard)
- [PART 5: Account Manager / Agent Dashboard](#part-5-account-manager--agent-dashboard)
- [PART 6: How All Four Dashboards Connect](#part-6-how-all-four-dashboards-connect)
- [PART 7: The Three Campaign Routing Scenarios](#part-7-the-three-campaign-routing-scenarios)
- [PART 8: Important System Rules and Permissions](#part-8-important-system-rules-and-permissions)
- [PART 9: Recommended Database and System Structure](#part-9-recommended-database-and-system-structure)
- [PART 10: Development Acceptance Criteria](#part-10-development-acceptance-criteria)
- [PART 11: Development Priority](#part-11-development-priority)
- [Final Product Direction](#final-product-direction)

---

# PART 1: Understanding the Entire System

## 1.1 What are we building?

MCOMLinks is a promotional distribution platform that allows 247GBS to manage rotating promotional content across participating businesses, locations, groups and campaigns.

The system should enable:

- Businesses to promote their products and services.
- Businesses to create coupons, offers and promotional campaigns.
- 247GBS to display business and brand promotions through centrally managed rotators.
- High Streets to have a shared promotional rotator.
- Groups to have their own promotional rotators and campaigns.
- Individual businesses to request dedicated promotional campaigns.
- Customers to discover offers through QR codes and promotional links.
- Agents and Account Managers to help businesses prepare and manage promotional content.
- Admin to monitor impressions, clicks, engagement, leads and sales.

The platform is not simply a link-shortening service or a collection of advertising banners.

It is a promotional network through which 247GBS distributes business and brand offers and helps those businesses achieve measurable commercial results.

## 1.2 The three main promotional arrangements

Developers must understand the difference between these three arrangements.

### A. High Street Rotator

This is the main shared promotional rotator for a particular High Street or location.

Every eligible participating member business can have its promotional products, services or offers included.

The offers are displayed according to the rotation configuration controlled by 247GBS.

For example:

- Peckham High Street has 40 participating businesses.
- Each business has submitted approved promotional content.
- The Peckham High Street Rotator can display those businesses' offers in the configured sequence.
- A customer scanning the High Street QR code accesses the High Street promotional experience.

The purpose is to help all participating businesses receive promotional exposure.

### B. Group Rotator / Group Campaign

A group can have its own promotional rotator and campaign.

For example:

- A group contains 10 businesses.
- Those 10 businesses want to promote their products and services together.
- The group can have a dedicated promotional experience containing approved offers from its participating businesses.

The group rotator must remain separate from the general High Street rotator, even though both operate under 247GBS control.

### C. Individual Business Campaign

A business can request a dedicated campaign when it wants more focused promotional exposure.

For example:

- A restaurant wants to promote a seasonal offer.
- Rather than relying only on its inclusion in the general High Street Rotator, it requests a dedicated campaign.
- 247GBS reviews and configures the campaign.
- Customers accessing the relevant campaign QR code or link are directed to that business's promotional experience.

The campaign has its own objective, promotional content and performance reporting.

**Important:** A dedicated business campaign must not take control of or interfere with the shared High Street Rotator.

---

# PART 2: Business Dashboard

## 2.1 Business arrives on MCOMLinks

A business enters MCOMLinks through its existing MCOM / Central Hub Solution ecosystem access.

The business should not have to create an entirely separate identity if its CHS account already provides the required authentication and business information.

The system should recognise:

- Business name.
- Business account ID.
- Business contact details.
- Business location.
- Postcode.
- High Street.
- Borough or local area.
- City.
- Existing agent or Account Manager, where assigned.
- Relevant membership/access status.

Where this information already exists in CHS, it should be retrieved rather than requested again.

The business is then taken to its MCOMLinks dashboard.

## 2.2 Business dashboard homepage

The homepage should be simple and action-oriented.

The business should immediately understand:

- What is MCOMLinks?
- What promotional opportunities are available?
- What offers have I submitted?
- Which rotators am I participating in?
- How do I request my own campaign?
- How well are my promotions performing?
- Who is helping me manage my promotions?

### Suggested dashboard layout

**Welcome to MCOMLinks**

*Your promotional hub for reaching customers through 247GBS.*

Dashboard sections:

- Overview
- My Products & Services
- My Offers & Coupons
- My Rotator Participation
- My Campaigns
- QR Codes & Promotional Links
- Performance & Analytics
- My Account Manager / Agent
- Support

The interface should not overwhelm business owners with technical configuration.

247GBS controls the complicated rotator settings. Businesses concentrate on their promotional content and objectives.

## 2.3 Business creates its promotional content

The first major activity is allowing the business to provide products, services or offers that can be promoted.

The dashboard should have two clear options:

- **Option 1: Promote a Product or Service**
- **Option 2: Create an Offer or Coupon**

These should be separate content types because a business may want to promote a normal product or service without offering a discount.

### Option 1: Promote a Product or Service

The business selects:

- Existing product.
- Existing service.
- New promotional product/service.

Where a product or service already exists in MCOM Mall, the system should allow the business to select and reuse it rather than create duplicate records.

If a new promotional item is required, the business provides:

- Product/service name.
- Short description.
- Promotional image.
- Destination URL or relevant internal product page.
- Call-to-action wording.
- Relevant category.
- Campaign availability, where applicable.

Examples of calls to action:

- View Product
- Buy Now
- Book Now
- Visit Website
- Learn More
- Contact Business

The business previews the promotional content before submitting.

It then selects **Submit for Approval**.

### Option 2: Create an Offer or Coupon

The business wants to promote a special deal.

For example:

- A restaurant offers a special lunch deal.
- A salon offers a seasonal service promotion.
- A retailer offers a limited-time product discount.

The business provides:

- Offer title.
- Offer description.
- Original price, if applicable.
- Promotional price, if applicable.
- Coupon code, if applicable.
- Terms and conditions.
- Start date.
- End date.
- Promotional image.
- Destination URL or internal destination.
- Call to action.
- Redemption instructions.

The system should allow different offer types, including:

- Discount offers.
- Fixed-price offers.
- Buy-one-get-one offers.
- Free-service offers.
- Vouchers.
- Special packages.
- General promotional announcements.

The business previews the offer and submits it for approval.

### Important approval rule

Submitting an offer does not mean it automatically appears on the rotator.

It enters the appropriate review process.

247GBS retains the right to approve, reject, request changes or determine where and how the offer is displayed.

## 2.4 Business selects its promotional participation

Once the business has promotional content, it can see the available promotional arrangements.

The dashboard should explain the three main opportunities.

### A. Participate in the High Street Rotator

The business sees its assigned High Street based on its existing CHS location.

For example:

- Business: Example Restaurant
- City: London
- Borough: Southwark
- High Street: Peckham

Available promotional arrangement:

- Peckham High Street Rotator

The business can see:

- The name of the High Street rotator.
- Its participation status.
- Its submitted offers.
- Its approved offers.
- Its promotional content currently included.
- Its campaign performance.

The business selects which approved products or offers it wants considered for inclusion.

It does not configure the entire rotator.

Admin determines the final arrangement.

### B. Participate in a Group Rotator

If the business belongs to a participating group, it can see the relevant group promotional opportunity.

For example:

- Group: Peckham Independent Retailers
- Participating businesses: 10
- Promotional arrangement: Group Rotator

The business can submit its approved offer to the group campaign.

The group administrator or authorised campaign manager can coordinate participating businesses, subject to 247GBS approval and control.

The business can see whether its offer is:

- Submitted.
- Awaiting approval.
- Approved.
- Included.
- Paused.
- Completed.

### C. Request an Individual Business Campaign

The business can request a dedicated campaign.

The dashboard should have a clear button:

**Request My Own Campaign**

When selected, the business is taken through a campaign request process.

It provides:

- Campaign name.
- Campaign objective.
- Product/service to promote.
- Offer or coupon, if applicable.
- Target audience.
- Intended location or geographical coverage.
- Campaign start date.
- Campaign end date.
- Desired outcome.
- Promotional content.
- Destination URL.
- Contact details.

The business should be able to explain what it wants to achieve.

For example:

- Generate more enquiries.
- Generate product sales.
- Increase bookings.
- Promote a seasonal offer.
- Increase awareness of a service.
- Attract customers to a physical location.
- Promote an online product to a local audience.

The business submits the request.

It then appears in the Admin Campaign Requests section.

The business does not automatically create or publish its own dedicated rotator. It requests the campaign, and 247GBS controls its configuration and activation.

## 2.5 Business manages its promotional content

The business should have a **My Promotions** section.

This section shows all promotional material associated with its account.

Each item should show:

- Promotional title.
- Product/service.
- Promotional image.
- Associated rotator or campaign.
- Submission date.
- Approval status.
- Publication status.
- Start and end dates.
- Performance.

Possible statuses:

| Status | Meaning |
|---|---|
| Draft | Business has not submitted it |
| Submitted | Awaiting admin review |
| Under Review | Admin is reviewing |
| Changes Required | Business must update the content |
| Approved | Approved for use |
| Scheduled | Awaiting campaign start |
| Active | Currently being promoted |
| Paused | Temporarily not displayed |
| Expired | Campaign period has ended |
| Rejected | Not approved |
| Completed | Campaign has finished |

The business should be able to edit its draft or return content requiring changes.

However, editing already-approved live content should trigger a review where the change affects the offer, destination, price or campaign terms.

This prevents unapproved changes from appearing on the promotional network.

## 2.6 Business views its QR codes and promotional links

The dashboard should include:

**My QR Codes & Links**

The business can see the promotional QR codes and links assigned to its participation.

These may include:

- High Street promotional QR code, where assigned.
- Group campaign QR code, where assigned.
- Dedicated business campaign QR code.
- Individual promotional link.

The business can:

- View the QR code.
- Download the QR code.
- Copy the promotional link.
- Preview the destination.
- See which campaign the code belongs to.
- View the performance associated with it.

QR codes should be centrally generated and managed.

A business should not be able to change a QR code's destination to an unapproved page.

The underlying dynamic destination should be managed by the platform.

## 2.7 Business views performance

The business should have a simple performance dashboard.

It should show:

- Total impressions.
- Offer views.
- Clicks.
- Engagement.
- Leads.
- Confirmed sales, where transaction tracking is integrated.
- Campaign performance.
- Performance by offer.
- Performance by rotator.
- Performance by QR code.
- Performance over time.

Example:

**My Promotional Performance**

| Metric | Example |
|---|---|
| Impressions | 2,500 |
| Offer views | 1,900 |
| Clicks | 240 |
| Leads | 55 |
| Confirmed sales | 18 |

These are illustrative values.

The system must distinguish an impression from a unique customer, and a click from a completed sale.

Where a sale occurs outside MCOMLinks, the platform should only report it as attributed sales if an approved tracking or confirmation mechanism exists.

## 2.8 Business communicates with its Account Manager

A business should see the Account Manager or Agent assigned to help it.

The dashboard should provide:

- Assigned person's name.
- Role.
- Contact or messaging option.
- Current tasks.
- Pending requests.
- Campaign support status.

The business can request help with:

- Uploading products.
- Creating promotional offers.
- Updating promotional content.
- Preparing campaigns.
- Resolving campaign issues.
- Understanding its performance.

The business should not have to figure everything out independently.

---

# PART 3: Admin Dashboard

## 3.1 Admin is the central controller

The Admin Dashboard is the most important operational component of MCOMLinks.

Henry explicitly stated that the rotators belong to 247GBS.

Therefore, admin must control the promotional network and its operation.

The Admin Dashboard should not simply be a page for uploading banners.

It should provide complete management of:

- Businesses.
- Products and services.
- Offers and coupons.
- High Street rotators.
- Group rotators.
- Individual business campaigns.
- Brands and partner promotions.
- QR codes and dynamic links.
- Agents and Account Managers.
- Approvals.
- Performance and analytics.

## 3.2 Admin homepage

Suggested menu structure:

- Overview
- Businesses
- Products & Services
- Offers & Coupons
- Rotator Management
  - High Street Rotators
  - Group Rotators
- Business Campaigns
- Brand & Partner Campaigns
- QR Codes & Dynamic Links
- Campaign Requests
- Approvals
- Agents & Account Managers
- Tasks & Assignments
- Analytics & Reports
- Settings

The admin homepage should provide a summary of the whole network.

For example:

- Total registered businesses.
- Active businesses.
- Businesses with approved promotions.
- Active High Street rotators.
- Active group rotators.
- Active business campaigns.
- Active brand campaigns.
- Pending campaign requests.
- Pending content approvals.
- Total impressions.
- Total clicks.
- Total leads.
- Attributed sales.

## 3.3 Admin manages businesses

Admin should be able to see every business participating in MCOMLinks.

Each business record should show:

- Business name.
- CHS account ID.
- Business location.
- City.
- Borough.
- High Street.
- Products/services submitted.
- Offers submitted.
- Rotator participation.
- Active campaigns.
- Assigned Account Manager or Agent.
- Promotional performance.
- Account status.

Admin should be able to:

- View business information.
- Approve participation.
- Suspend promotional participation.
- Assign an Account Manager.
- Assign an Agent.
- View all promotional material.
- Review campaign requests.
- View performance.

A business suspension should prevent its promotional content from appearing in new rotator displays, subject to the handling of already-open customer sessions.

## 3.4 Admin manages promotional content

The Products & Services section allows admin to see the content submitted by businesses.

Admin can:

- Approve.
- Reject.
- Request amendments.
- Edit or correct content where authorised.
- Assign content to a campaign.
- Pause content.
- Remove expired content.
- Select approved 247GBS promotional content.

The Offers & Coupons section should provide equivalent management for special offers.

Admin must be able to include 247GBS products, business-owner products and brand products in the promotional network.

This follows Henry's instruction that 247GBS can put whatever approved promotional material it wants into the rotators.

## 3.5 Admin creates and manages High Street Rotators

This is a central feature.

Admin should have a dedicated section:

**High Street Rotator Management**

The page should show all configured High Street rotators.

Example:

| High Street | City | Businesses | Status |
|---|---|---|---|
| Peckham | London | 40 | Active |
| Oxford Street | London | 75 | Active |
| Regent Street | London | 32 | Active |
| Example High Street | Manchester | 20 | Draft |

These are example records.

### Creating a High Street Rotator

Admin selects:

**Create High Street Rotator**

The system provides:

- Rotator name.
- City.
- Borough/local area.
- High Street.
- Participating businesses.
- Approved promotional content.
- Rotation configuration.
- Campaign/display settings.
- Associated dynamic QR code.
- Activation status.

The system should automatically identify eligible businesses from their existing location records.

Admin should not have to manually recreate business location information.

### Adding businesses

Admin can see businesses assigned to that High Street.

For example, Peckham High Street:

- Restaurant A.
- Retailer B.
- Salon C.
- Shop D.
- Service Provider E.

The system should show which businesses have submitted promotional content and which have approved offers.

Businesses without approved content should not be represented as having an active promotional offer.

### Configuring the rotation

The meeting discussed four rotation types, including sequential and random.

The exact four types must be confirmed before final implementation.

The system should support the confirmed rotation strategies and their associated configuration.

The configuration may include:

- Display order.
- Rotation weights, where supported.
- Eligible promotional items.
- Content start/end dates.
- Display priority.
- Paused items.
- Campaign restrictions.

Admin should be able to preview the rotator before publishing.

### Activating the rotator

Once configured, admin selects:

**Activate Rotator**

The system publishes the promotional experience.

The associated dynamic QR code and link become available for customer access.

## 3.6 Admin manages Group Rotators

Admin should have a separate section:

**Group Rotator Management**

The group rotator works similarly to a High Street rotator, but its participants are determined by the group.

Admin can:

- View available groups.
- Create or activate a group promotional rotator.
- Select participating businesses.
- Approve group promotional content.
- Configure rotation.
- Assign a dynamic QR code.
- Schedule the campaign.
- Activate, pause or close the rotator.
- Monitor its performance.

Example:

- Group: Peckham Independent Retailers.
- Participants: 10 businesses.
- Each business submits its approved promotional content.
- Admin selects the relevant content and configures the group rotator.
- Customers scanning the group QR code access the group campaign.

**Important:** Group rotators are separate promotional experiences, not duplicates that allow groups to take over the main High Street rotator.

## 3.7 Admin manages individual Business Campaigns

Admin should have a separate section:

**Business Campaign Management**

This section receives requests from businesses.

The workflow is:

1. Business submits campaign request.
2. Admin receives notification.
3. Admin reviews the objective.
4. Admin checks promotional content.
5. Admin reviews the intended audience and location.
6. Admin approves, rejects or requests changes.
7. Admin configures the campaign.
8. Admin assigns the relevant promotional content.
9. Admin creates or assigns the campaign's dynamic QR code/link.
10. Admin previews the campaign.
11. Admin schedules or activates it.
12. System begins recording performance.

Admin should be able to manage the campaign independently of the general High Street rotator.

The campaign should have its own:

- Campaign ID.
- Business ID.
- Promotional content.
- Objective.
- Start/end dates.
- Destination.
- QR code/link.
- Performance data.
- Status.

## 3.8 Admin manages Brand and Partner Campaigns

The promotional network should not be restricted to small businesses.

Admin should be able to introduce promotional content from:

- National brands.
- Business partners.
- Affiliate advertisers.
- 247GBS partners.
- Other approved commercial sources.

For example, a national brand might want to sponsor a particular local area.

Admin can create a brand campaign and determine:

- Brand.
- Campaign name.
- Promotional material.
- Target locations.
- Eligible rotators.
- Campaign period.
- Destination URL.
- Tracking parameters.
- Sponsor attribution.
- Campaign performance.

This supports Henry's wider ambition of allowing brands to gain exposure in locations where they may not have a physical shop.

Where affiliate offers are used, the system should preserve the correct affiliate tracking destination and required disclosure.

## 3.9 Admin controls dynamic QR codes

This is one of the most important technical areas.

Admin should have a dedicated:

**QR Code & Dynamic Link Management section.**

Every QR code should be associated with a defined promotional destination.

Possible destination types:

- High Street Rotator.
- Group Rotator.
- Individual Business Campaign.
- Individual Promotional Offer.

The QR code should not need to be replaced every time the underlying campaign content changes.

Instead, the QR code should point to a controlled dynamic destination.

Admin should be able to:

- Generate QR codes.
- Associate them with a rotator or campaign.
- Activate/deactivate codes.
- Change an approved destination.
- View scan statistics.
- View associated clicks.
- View campaign attribution.
- Download QR artwork.
- Test the destination.

### Important dynamic QR-code logic

Henry explained that the QR code should be dynamic and that the customer should be directed to the relevant promotional experience.

The system must therefore support contextual destinations.

For example:

- A High Street poster QR code opens the High Street Rotator.
- A group promotional poster QR code opens the Group Campaign.
- A business campaign QR code opens the Individual Business Campaign.

The underlying QR code should identify its assigned campaign or promotional context.

If the customer scans a QR code intended for an individual business campaign, it should not unexpectedly open the general High Street rotator.

The same applies to group campaigns.

The destination must be predictable, traceable and controlled by 247GBS.

## 3.10 Admin manages agents and Account Managers

Admin should have a dedicated management section.

Admin can:

- Add agents.
- Add Account Managers.
- Assign businesses.
- Reassign businesses.
- Create tasks.
- Monitor task completion.
- Review submitted work.
- Approve completed work.
- View business support activity.
- Monitor agent performance.

A business may have one primary Account Manager and additional task-based agent support, if required.

The system must distinguish between the two roles and apply their respective permissions.

## 3.11 Admin analytics

Admin needs network-wide reporting.

Reports should be filterable by:

- Date.
- City.
- Borough.
- High Street.
- Business.
- Group.
- Rotator.
- Campaign.
- Brand.
- QR code.
- Agent/Account Manager.

Admin should be able to see:

- Impressions.
- Unique visitors, where reliably measurable.
- Offer views.
- Clicks.
- QR scans.
- Leads.
- Confirmed sales.
- Campaign conversion rates.
- Promotional performance.

The purpose is to identify which businesses, locations and campaigns are generating results.

---

# PART 4: Customer Dashboard

## 4.1 Customer discovers MCOMLinks

Customers should not need to understand the internal structure of MCOMLinks.

They simply want to discover interesting businesses, products and offers.

They can enter through:

- A High Street QR code.
- A group campaign QR code.
- A business promotional QR code.
- A promotional link.
- A shared campaign link.

The system identifies the destination and opens the appropriate promotional experience.

The customer should not be forced through an unnecessary registration process before viewing publicly available promotional content.

## 4.2 Customer opens a High Street Rotator

Example:

- A customer is walking around Peckham.
- They see a 247GBS promotional poster with a QR code.
- They scan it.
- The system opens: **Discover Peckham**

The customer sees a promotional experience containing approved offers from participating businesses.

Each offer should have:

- Business name.
- Promotional image.
- Product/service name.
- Short description.
- Offer details, if applicable.
- Call to action.

The customer can swipe, scroll or otherwise navigate between the promotional items.

The customer can select an offer.

For example:

**Restaurant A – Special Lunch Offer**

The customer selects:

**View Offer**

They are taken to the relevant offer destination.

This may be an internal MCOM page or an approved external business website.

## 4.3 Customer opens a Group Campaign

A customer scans a QR code displayed on a group's promotional material.

The system opens the group promotional experience.

For example:

**Peckham Independent Retailers**

The customer sees offers from participating group businesses.

The experience should clearly identify the group and its participating businesses.

The customer can browse and select individual offers.

Selecting an offer takes the customer to the appropriate business destination.

The customer should not be redirected to an unrelated High Street campaign.

## 4.4 Customer opens an Individual Business Campaign

A customer scans a business-specific campaign QR code.

The system opens that business's dedicated campaign.

For example:

**Restaurant A – Summer Dining Campaign**

The customer sees:

- Campaign headline.
- Business details.
- Promotional images.
- Offer information.
- Campaign terms.
- Call to action.

The customer can:

- View the offer.
- Visit the website.
- Make a booking.
- Contact the business.
- Purchase a product.
- Redeem a coupon, where supported.

The campaign must retain its own tracking identity.

## 4.5 Customer follows a promotional offer

When a customer selects an offer, the platform records the relevant interaction.

The event should include:

- Customer/session identifier, where available.
- Offer ID.
- Business ID.
- Campaign ID.
- Rotator ID.
- QR code ID, where applicable.
- Timestamp.
- Destination.
- Interaction type.

This allows the platform to understand where the customer came from and which offer they selected.

The system should respect applicable privacy and consent requirements.

## 4.6 Customer creates an account

Account creation should be optional for public browsing.

However, a customer may be invited to register to access additional features.

The registration should use the existing CHS consumer account where available.

Once registered, the customer can access a customer dashboard.

Suggested sections:

- Overview.
- Discover Offers.
- My Saved Offers.
- My QR Activity.
- My Coupons.
- My Redemptions.
- Followed Businesses.
- My Groups.
- Notifications.
- My Account.

### My Saved Offers

Customers can save offers they are interested in.

### My Coupons

Customers can view available coupons and their conditions.

### My Redemptions

Where redemption functionality is integrated, customers can view their redeemed offers.

### Followed Businesses

Customers can follow businesses they are interested in.

### My Groups

Customers can discover participating business groups and their promotions, where group participation permits public access.

### My QR Activity

Customers can view relevant promotional interactions associated with their account where tracking and privacy permissions allow it.

The customer dashboard should make it easier to return to offers rather than requiring customers to scan the same promotional material again.

---

# PART 5: Account Manager / Agent Dashboard

## 5.1 Why this dashboard is important

Henry's discussion made it clear that business owners may not have the time to manage everything themselves.

The team specifically discussed connecting businesses to agents who can help upload products and services.

Therefore, the Account Manager/Agent dashboard is not an optional administrative extra.

It is an important operational support component.

The purpose is to ensure businesses can participate in MCOMLinks without being overwhelmed by the platform.

The Account Manager/Agent should help businesses get their promotional material ready, maintain their campaigns and resolve operational issues.

## 5.2 Account Manager/Agent homepage

Suggested dashboard sections:

- Overview.
- My Assigned Businesses.
- My Tasks.
- Business Products & Services.
- Offers & Coupons.
- Campaign Requests.
- Rotator Participation.
- QR Codes & Links.
- Submitted Work.
- Completed Tasks.
- Business Performance.
- Messages & Support.

The dashboard should clearly show the agent's responsibilities and outstanding work.

## 5.3 Agent receives a business assignment

Admin assigns a business to an agent or Account Manager.

The agent receives a notification.

Example:

- Business: Peckham Restaurant A.
- Assignment: Help prepare MCOMLinks promotional content.

Task:

- Review business products/services.
- Prepare promotional offer.
- Upload promotional image.
- Configure the offer destination.
- Submit for review.

The agent opens the assignment and accepts it.

The business should appear under **My Assigned Businesses**.

## 5.4 Agent reviews the business profile

The agent opens the business record.

They should see the information required to support the business:

- Business name.
- Business contact details.
- Business location.
- High Street.
- Existing products/services.
- Existing promotional content.
- Current rotator participation.
- Existing campaigns.
- Assigned tasks.

The agent should not have to ask the business to repeat information already held in CHS or MCOM Mall.

## 5.5 Agent helps upload products and services

The agent can assist the business with preparing promotional content.

For example:

- The business wants to promote three services.

The agent:

1. Reviews the services.
2. Selects the relevant services.
3. Adds promotional images.
4. Prepares descriptions.
5. Adds appropriate calls to action.
6. Checks the destination URLs.
7. Previews the promotional material.
8. Submits it for approval.

The system records that the content was prepared by the agent on behalf of the business.

The business should retain ownership of its business information and promotional content.

The agent is helping operate the account, not taking ownership of it.

## 5.6 Agent helps create offers and coupons

The agent can also help the business create promotional offers.

For example:

- A business wants to promote a £20 service.

The agent helps prepare:

- Offer title.
- Description.
- Promotional image.
- Terms.
- Start/end dates.
- Call to action.
- Destination.

The offer is then submitted for approval.

The agent cannot independently publish unapproved content.

## 5.7 Agent helps prepare campaign requests

If a business wants its own campaign, the agent can help prepare the request.

The agent collects the business's objective and promotional details.

The agent prepares the campaign request and submits it for the business or records the business's authorisation.

The request then enters the Admin Campaign Requests queue.

Admin makes the approval and configuration decision.

## 5.8 Agent monitors business promotions

The agent should be able to see the promotional status of assigned businesses.

For example:

| Business | Promotion | Status |
|---|---|---|
| Restaurant A | Lunch Offer | Active |
| Salon B | Hair Package | Awaiting Approval |
| Retailer C | Product Promotion | Changes Required |

This allows the agent to identify what needs attention.

## 5.9 Agent manages tasks

The system should include a proper task workflow.

A task can be created by:

- Admin.
- Account Manager.
- Business owner, through a support request.

Example task:

**Prepare and upload a new promotional offer for Restaurant A.**

Task lifecycle:

1. Task created.
2. Task assigned.
3. Agent accepts.
4. Agent works on it.
5. Agent submits the result.
6. Account Manager/Admin reviews it.
7. Work is approved or returned for amendments.
8. Task is completed.

The system should maintain an audit trail.

It should record:

- Who created the task.
- Who received it.
- Who accepted it.
- Work submitted.
- Submission date.
- Reviewer.
- Approval/rejection.
- Completion date.

## 5.10 Account Manager responsibilities versus Agent responsibilities

These roles should be configurable by Admin.

A recommended distinction is:

### Account Manager

Responsible for the overall relationship and coordination of assigned businesses.

Can:

- Manage assigned business relationships.
- Coordinate promotional activity.
- Assign or coordinate agent tasks.
- Monitor business progress.
- Review promotional preparation.
- Support campaign requests.
- Report to Admin.

### Agent

Responsible for carrying out assigned operational work.

Can:

- Assist with product uploads.
- Prepare offers.
- Upload promotional images.
- Help create promotional content.
- Support QR-code distribution.
- Complete assigned tasks.
- Report completed work.

Both roles should operate within permissions granted by Admin.

Neither role should be able to change central rotator configurations or independently publish campaigns unless explicitly authorised.

---

# PART 6: How All Four Dashboards Connect

The platform must operate as one workflow.

Consider this complete example.

## Scenario: A restaurant joins the Peckham High Street Rotator

**Step 1 – Business enters MCOMLinks**

A restaurant already has a CHS account.

It enters MCOMLinks.

The system recognises its business information and Peckham location.

**Step 2 – Business is assigned support**

Admin assigns an Account Manager.

The Account Manager reviews the business and assigns an agent to assist with promotional preparation.

**Step 3 – Promotional content is prepared**

The agent helps the restaurant upload its products and services.

The restaurant wants to promote a lunch offer.

The offer is prepared and submitted.

**Step 4 – Admin reviews the offer**

Admin receives the submission.

Admin checks the content, terms, image and destination.

Admin approves the offer.

**Step 5 – Offer becomes eligible for the High Street Rotator**

The offer is associated with the Peckham High Street Rotator.

Admin controls its inclusion and display configuration.

**Step 6 – The rotator displays the offer**

The approved promotional content becomes part of the Peckham promotional experience.

The restaurant does not control the other businesses' content or the overall rotator.

**Step 7 – Customer discovers the offer**

A customer scans the Peckham High Street QR code.

The Peckham Rotator opens.

The customer browses the available businesses and sees the restaurant's lunch offer.

**Step 8 – Customer takes action**

The customer selects the offer.

They are taken to the restaurant's booking page or other approved destination.

**Step 9 – System records engagement**

The platform records the relevant impression and click events.

If the customer completes a tracked booking or purchase, the relevant conversion can also be recorded.

**Step 10 – Business sees its results**

The restaurant opens its dashboard.

It can see its promotional activity and performance.

The Account Manager can also monitor the business's progress.

Admin can see the performance of the entire Peckham Rotator.

This is the complete connection between all four dashboards.

---

# PART 7: The Three Campaign Routing Scenarios

Developers must implement these scenarios separately.

## Scenario A: High Street campaign

A customer scans the High Street QR code.

The system identifies:

- Destination type: High Street Rotator.
- Destination: Peckham High Street.

The customer sees the shared promotional content from eligible participating businesses.

## Scenario B: Group campaign

A customer scans a group promotional QR code.

The system identifies:

- Destination type: Group Campaign.
- Destination: Peckham Independent Retailers.

The customer sees approved offers belonging to the group.

## Scenario C: Individual business campaign

A customer scans a business campaign QR code.

The system identifies:

- Destination type: Business Campaign.
- Destination: Restaurant A – Summer Campaign.

The customer sees the restaurant's dedicated campaign.

The system must not confuse these destinations.

A dynamic QR code should resolve to its assigned promotional context.

If an administrator changes an approved destination, the system should retain the appropriate audit trail and prevent invalid or unauthorised redirects.

---

# PART 8: Important System Rules and Permissions

| Function | Business | Agent | Account Manager | Admin |
|---|---|---|---|---|
| View business profile | Own | Assigned | Assigned | All |
| Submit products/services | Own | Assist | Assist/coordinate | All |
| Submit offers | Own | Assist | Assist/coordinate | All |
| Approve promotional content | No | No | Only if authorised | Yes |
| Join High Street Rotator | Request/participate | Assist | Coordinate | Control |
| Create Group Rotator | Request | No | No | Yes |
| Request individual campaign | Yes | Assist | Assist | Yes |
| Approve campaigns | No | No | Only if authorised | Yes |
| Configure central rotators | No | No | No | Yes |
| Generate campaign QR codes | View assigned | View assigned | View assigned | Yes |
| View business analytics | Own | Assigned | Assigned | All |
| View network analytics | No | No | Limited, if authorised | Yes |
| Assign agents | No | No | Only if authorised | Yes |
| Manage all businesses | No | No | No | Yes |

The permission model should be role-based and support additional restrictions where needed.

---

# PART 9: Recommended Database and System Structure

Developers should avoid storing everything as one generic rotator record.

The system needs distinct records for the different entities.

Recommended core entities:

- Business
- BusinessProduct
- BusinessService
- PromotionalOffer
- Coupon
- Rotator
- RotatorItem
- RotatorLocation
- Group
- GroupMembership
- Campaign
- CampaignParticipant
- QRCode
- DynamicLink
- Agent
- AccountManager
- BusinessAssignment
- Task
- TrackingEvent
- Lead
- Conversion
- Approval
- Notification
- AuditLog

## Important relationships

- A business can have multiple products, services and offers.
- A business can participate in a High Street Rotator.
- A business can participate in multiple group campaigns, subject to eligibility.
- A business can request multiple individual campaigns.
- A rotator can contain multiple promotional items.
- A promotional item can be associated with different eligible campaigns or rotators, provided its configuration and permissions allow it.
- A campaign has its own promotional content, destination and tracking identity.
- A QR code is associated with a specific destination configuration.
- An Account Manager can oversee multiple businesses.
- An Agent can receive multiple tasks.
- A business can have multiple tracking events and campaign performance records.

## Critical technical distinction

The following should not be treated as interchangeable:

- **Rotator:** the promotional display configuration.
- **Campaign:** the organised promotional activity.
- **RotatorItem:** the individual content displayed within a rotator.
- **QRCode:** the physical/digital access mechanism.
- **DynamicLink:** the controlled destination resolver.
- **TrackingEvent:** the record of customer interaction.

This separation will make the system easier to extend and maintain.

---

# PART 10: Development Acceptance Criteria

Before considering MCOMLinks operational, developers should demonstrate the following.

## Business Dashboard

- Business can enter through CHS authentication.
- Existing business details are retrieved.
- Business can submit products and services.
- Business can create promotional offers.
- Business can preview content.
- Business can submit content for approval.
- Business can view its High Street Rotator participation.
- Business can request an individual campaign.
- Business can view group participation where applicable.
- Business can view assigned QR codes and links.
- Business can view performance.
- Business can communicate with its assigned support person.

## Admin Dashboard

- Admin can manage participating businesses.
- Admin can approve/reject content.
- Admin can create High Street Rotators.
- Admin can configure eligible business content.
- Admin can create Group Rotators.
- Admin can manage individual business campaigns.
- Admin can manage brand/partner promotions.
- Admin can control rotation settings.
- Admin can generate and manage QR codes.
- Admin can manage dynamic destinations.
- Admin can assign Account Managers and Agents.
- Admin can review tasks.
- Admin can view network analytics.

## Customer Dashboard

- Customer can access public promotional content without mandatory registration.
- High Street QR code opens the correct High Street Rotator.
- Group QR code opens the correct Group Campaign.
- Business QR code opens the correct Business Campaign.
- Customer can browse promotional content.
- Customer can open offer destinations.
- Customer can register through the appropriate consumer account flow.
- Registered customers can save and revisit offers.
- Redemption activity is recorded where supported.

## Account Manager / Agent Dashboard

- Admin can assign businesses.
- Admin can create tasks.
- Agents can accept tasks.
- Agents can prepare products/services and offers.
- Agents can submit completed work.
- Account Managers can monitor assigned businesses.
- Work can be reviewed and returned for changes.
- Completed tasks are recorded.
- Business and task activity is auditable.
- Agents cannot change central rotator configurations without permission.

## System-wide

- All four dashboards use the same underlying business and campaign records.
- Rotators are controlled by 247GBS.
- Businesses cannot interfere with other businesses' promotions.
- Group campaigns remain distinct from High Street campaigns.
- Individual campaigns remain distinct from shared rotators.
- QR codes resolve to the correct promotional destinations.
- Tracking events retain campaign and business attribution.
- Expired promotions are handled correctly.
- Mobile experience works properly.
- Admin can preview and test before activation.

---

# PART 11: Development Priority

To avoid building too many disconnected features at once, implementation should follow the actual operational dependencies.

## Phase 1 – Core foundation

- CHS authentication and business identification.
- Business dashboard.
- Admin dashboard.
- Product/service and offer submission.
- Content approval workflow.
- Agent and Account Manager assignments.

## Phase 2 – Rotator functionality

- High Street Rotator creation.
- Business participation.
- Rotator item management.
- Confirmed rotation strategies.
- Customer-facing rotator.
- Mobile browsing and interaction.

## Phase 3 – Campaign functionality

- Business campaign requests.
- Group Rotators.
- Individual Business Campaigns.
- Brand and partner promotions.
- Campaign approval and scheduling.

## Phase 4 – QR codes and analytics

- Dynamic QR-code generation.
- Destination routing.
- Campaign attribution.
- Impressions and click tracking.
- Lead tracking.
- Sales/conversion integration.
- Business and admin reports.

## Phase 5 – Customer and operational improvements

- Customer accounts.
- Saved offers.
- Coupon management.
- Redemption integration.
- Notifications.
- Agent performance reports.
- Advanced campaign analytics.

**The core High Street Rotator should be demonstrated with real participating business content before proceeding to more advanced promotional functionality.**

---

# Final Product Direction

MCOMLinks must be built around the following operating model:

- 247GBS owns and controls the promotional network.
- Businesses contribute products, services, coupons and offers. They can participate in their local High Street Rotator, join group campaigns or request individual campaigns.
- Admin decides what is approved, where it appears, how the rotators operate and when campaigns go live.
- Account Managers and Agents help businesses prepare their promotional content, complete tasks and participate without having to manage every technical detail themselves.
- Customers access the promotional network through QR codes and links, discover offers and take action.
- The system records promotional activity so that businesses and 247GBS can understand the results.

The three promotional destinations must remain distinct:

- **High Street Rotator** – shared promotion for participating local businesses.
- **Group Rotator** – promotion for businesses participating in a particular group.
- **Individual Business Campaign** – dedicated promotion for a particular business.

All three operate within the same centrally controlled 247GBS ecosystem.

The ultimate objective is not simply to give businesses somewhere to display advertisements. It is to create a promotional network where businesses can work together, receive exposure, attract customers and generate measurable commercial activity, with 247GBS managing the infrastructure that makes it possible.
