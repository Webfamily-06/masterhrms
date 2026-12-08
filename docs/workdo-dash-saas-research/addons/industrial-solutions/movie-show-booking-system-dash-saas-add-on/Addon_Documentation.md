# Movie Show Booking System — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/movie-show-booking-system-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Movie Show Booking System – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage movie show bookings and ticket operations in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/movie-show-booking-system-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MovieShowBookingSystem |
| **Documented Sections** | 26 |
| **Documentation Word Count** | 3835 words |
| **Embedded Workflow Screenshots** | 50 images |
| **Cross-Module References** | Account, System Setup, Lead |
| **Detected UI Actions** | Create, Edit, Delete, Save Changes, View, Schedule, Send |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup by configuring Site Settings (logos, hero banners), Service Hours (Open/Closed days and operating times), Tax rates (e.g., GST 10%), Food & Beverage catalog, Movie Types, Cast Types, and Movie Screens—including designing tiered seating layouts via Prepare Seats. Programming proceeds in Manage Movies and Manage Movie Casts, followed by Manage Movie Shows where selecting a movie, screen, and date auto-generates conflict-free time slots based on film duration (strictly blocking Closed service days). Ticket sales occur via the online storefront (browsing genres, cast, reviews, selecting visual seats, adding snacks, viewing tax-inclusive checkout summaries, and receiving a unique Booking ID) or via the 3-step Manage Bookings wizard at the box office. Finance and concession clerks finalize offline ticket payments in Manage Payments (`Mark as Paid` auto-confirms the booking) and settle snack orders in Manage Food Orders (`Clear Payment` locks editing to View-only), while reviews and contact inquiries flow into Manage Reviews and Manage Contacts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Service Hours, Screens, Seat Maps, Foods & Tax"] --> B["Publish Movies, Casts & Auto-Generate Show Slots"]
  B --> C{"Booking Channel"}
  C -->|"Online Patron"| D["Visual Seat Map + Snack Add-Ons + Tax Checkout"]
  C -->|"Box Office Admin"| E["3-Step Manual Booking & Offline Payment"]
  D --> F["Issue Booking ID & Confirm Payment"]
  E --> F
  F --> G["Clear Concession Food Orders (Read-Only Lock)"]
  F --> H["Publish Patron Movie Reviews & Update Dashboard"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Visual Seating Layout Preparation | Admin adds priced seating sections (e.g., Platinum, Economy) on a Movie Screen and clicks Prepare Seats then Save Changes | Generates coordinate matrix of seat rows/columns mapped to section price tiers and persists auditorium layout template | Renders live right-pane seating layout preview and exposes interactive color-coded seats on both frontend checkout and Step 2 of Manage Bookings |
| Duration & Service-Hours Showtime Slot Generation | Manager selects a Movie, Screen, and Date inside Manage Movie Shows | Reads film Duration and checks System Setup Service Hours for the selected day of week to compute available non-overlapping screening slots | Displays selectable Available Time Slots on open days, or blocks slot generation completely if the chosen day is configured as Closed |
| Live Seat, Snack & Multi-Tax Calculation | Customer selects priced seats and increments Food & Beverage quantities during checkout | Sums section-based ticket prices plus food items and applies all configured System Setup Tax percentages as itemized tax lines | Updates live Booking Summary panel in real time and outputs an itemized final total and unique Booking ID upon confirmation |
| Offline Booking Payment Confirmation | Clerk clicks Mark as Paid on a Pending payment record inside Manage Payments | Updates payment status from Pending to Paid and cascades confirmation state to the parent Booking record | Automatically flips the associated booking status from Pending to Confirmed and updates Dashboard Total Revenue and Today's Revenue |
| Food Order Payment Clearance & Immutability | Attendant clicks Clear Payment on an Unpaid food order and confirms the popup prompt | Marks the concession order Paid against the linked Booking and selected Bank Account and locks mutation controls | Hides Edit and Delete buttons on the Paid food order row, leaving only the View button active |


### Documented Data Table Schemas
- **Columns:** Booking ID, Customer, Movie, Date & Time, Seats, Amount, and Status, allowing you to monitor and track the most recent customer bookings across all movies and screens


### Documented Lifecycle & Status Transitions
- Status from the respective dropdown, then click “Apply” to filter the data or “Clear” to reset it

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Movie Show Booking Add-On is a complete cinema management solution that allows administrators to manage movies, shows, screens, seating layouts, bookings, payments, food orders, reviews, contacts, subscribers, taxes, and website content from a centralized dashboard. It provides real-time insights into total bookings, revenue, movies, and shows, along with booking trends and recent transactions. The system supports full configuration of movie types, cast types, screens with dynamic seating layouts, show scheduling based on service hours, and automated tax calculations. Administrators can also customize site settings, banners, pages, contact information, social links, and business hours. From creating movies and assigning casts to managing bookings, offline payments, and food orders, the Add-On streamlines both frontend customer booking experiences and backend operational control in one integrated platform.

### How To Install the Add-On?

To Set Up the Movie Show Booking Add-On, you can follow this link: Setup Add-On.

### How to Use the Movie Show Booking Add-On?


#### Movie Show Booking Dashboard

- The dashboard provides a complete overview of your movie booking system’s performance through various visual elements and quick access features.
- At the top, you’ll find a QR code that customers can scan to directly access the booking page, along with a “Copy Link” button to share the booking website link easily.
- The dashboard displays important summary cards showing Total Bookings, Total Revenue (with today’s revenue shown below), Total Movies, and Total Shows, giving you instant insights into your business metrics at a glance.
- The dashboard includes a Bookings Trend chart that displays the last 7 days of booking data as a line graph, allowing you to track booking activity over time and identify your busiest days at a glance.
- The Recent Payments panel on the right side shows the latest payment records with each entry displaying the Booking ID, Customer Name, Movie, Number of Seats, Payment Status (Paid or Pending), Amount, and Date, giving you a quick view of your most recent transactions.
- The Recent Bookings table at the bottom displays the last 10 bookings with columns for Booking ID, Customer, Movie, Date & Time, Seats, Amount, and Status, allowing you to monitor and track the most recent customer bookings across all movies and screens.

- **UI Screenshot:** `movieshowbooking-system-dash1.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash1.webp))

#### System Setup


##### Movie Types

- To add a new Movie Type, click the “Create” button and enter the movie type name (e.g., Action, Horror, Comedy) in the Name field. The list page displays a table with the Name and Action columns. Available actions: you can use ‘Edit’ to modify the movie type detail and ‘Delete’ to remove it.
- Once a Movie Type is created, it appears on the Movies Listing Page as a genre filter tag below each movie card (e.g., Action, Thriller) and also inside the Movie Detail Page as the genre label shown alongside the movie information.

- **UI Screenshot:** `movieshowbooking-system-dash2.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash2.webp))

- **UI Screenshot:** `movieshowbooking-system-dash3.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash3.webp))

##### Cast Types

- To add a new Cast Type, click the “Create” button and enter the cast type name (e.g., Lead Actor, VFX Supervisor, Antagonist) in the Name field. The list page displays a table with the Name and Action columns. In the action column, you can use ‘Edit’ to modify the cast types detail and ‘Delete’ to remove it.
- Once a Cast Type is created, it appears on the Movie Detail Page under the Cast section, where each cast member is shown with their name and their assigned cast type label (e.g., Brec Bassinger, Lead Actor).

- **UI Screenshot:** `movieshowbooking-system-dash4.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash4.webp))

- **UI Screenshot:** `movieshowbooking-system-dash5.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash5.webp))

##### Movie Screens

- To add a new Movie Screen, click the “Create” button and enter the screen name (e.g., Grand Hall, Luxury Screen) in the Name field. The list page displays a table with the Name and Action columns.
- Each entry has three actions: a Seating Layout to configure the seating for a screen, Edit to modify the movie screen detail, and Delete to remove them.
- When you click the seating Layout button, this opens the Seating Layout page for that specific screen. Click the “Create” button to add a section, then fill in the Section Name (e.g., Platinum, Economy), Price per Seat, Total Seats, Rows, Seats per Row, and Aisle After Seat (the seat numbers where an aisle gap should appear, e.g., 6,12).
- Click “Prepare Seats” to preview the layout on the right side, then click “Save Changes” to confirm. Multiple sections with different prices can be added to a single screen.
- Once the screen and its seating layout are saved, the screen name appears on the Movie Detail Page under the Showtimes section, and the full seat layout appears on the Seat Selection Page, where users can see each section with its name and price (e.g., $500.00 Premium, $300.00 Regular) and select their preferred seats before proceeding to payment.

- **UI Screenshot:** `movieshowbooking-system-dash6.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash6.webp))

- **UI Screenshot:** `movieshowbooking-system-dash7.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash7.webp))

##### Site Settings

- This section controls the overall look and identity of the website. Fill in the Site Logo (shown in the header), Footer Logo (shown in the footer on a dark background), and Favicon (the small icon that appears on the browser tab).
- Enter the Footer Text (e.g., “BookMyScreen. All rights reserved”) and select the Hero Banners by clicking “Browse” to upload multiple banner images. Click “Save Changes” to apply.
- Once saved, the Site Logo appears in the top navigation bar across all pages; the Footer Logo appears in the footer section at the bottom of every page; the Favicon appears on the browser tab, the Footer Text appears as the copyright line at the bottom of the footer; and the Hero Banners appear as the sliding banner images on the Homepage.

- **UI Screenshot:** `movieshowbooking-system-dash8.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash8.webp))

- **UI Screenshot:** `movieshowbooking-system-dash9.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash9.webp))

##### About Section

- This section controls the content displayed on the About page. Enter the Sub Text (the short description shown below the page heading), write the full story content in the Content editor using the formatting toolbar, upload a Background Image by clicking “Browse,” and fill in the Our Mission items by entering a Name, selecting an Icon, and writing a Description for each item. Click “Save Changes” to apply.
- Once saved, the Sub Text appears as the subtitle under the “About Us” heading, the Content appears as the “Our Story” paragraph on the About page, the Background Image appears as the image displayed beside the story content, and each Mission item appears as a card under the “Our Mission” section with its icon, name, and description.

- **UI Screenshot:** `movieshowbooking-system-dash10.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash10.webp))

- **UI Screenshot:** `movieshowbooking-system-dash11.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash11.webp))

##### Contact Us

- This section manages all the contact information displayed on the Contact page. Fill in the Contact Title (the short description shown under the page heading), Email, Support Email, Phone, and Emergency/Support phone number.
- Under Our Location, enter the full Address and paste the Google Maps Embed Code to show the map. Click “Save Changes” to apply.
- Once saved, the Contact Title appears as the subtitle on the Contact Us page, the Email and Support Email appear under Email Addresses in the Our Information panel, the Phone and Emergency numbers appear under Phone Numbers in the Our Information panel, the Address appears under Office Location, and the Google Maps Embed Code renders as the interactive map at the bottom of the Contact page.

- **UI Screenshot:** `movieshowbooking-system-dash12.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash12.webp))

- **UI Screenshot:** `movieshowbooking-system-dash13.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash13.webp))

- **UI Screenshot:** `movieshowbooking-system-dash14.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash14.webp))

##### Service Hours

- This section sets the opening and closing hours for each day of the week. For each day (Monday through Sunday), set the status to Open or Closed using the dropdown, then enter the Opening Time and Closing Time. Click “Save Changes” to apply.
- Once saved, the service hours appear under Business Hours in the Our Information panel on the Contact page, showing each day with its corresponding open and close times (e.g., Monday: 09:00 – 23:00).

- **UI Screenshot:** `movieshowbooking-system-dash15.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash15.webp))

##### Social Links

- This section manages the social media icons shown on the website. For each item, select the Social Media Icon (e.g., Facebook, Instagram, Twitter, YouTube) and enter the full URL for that platform. Click ” Add Social Link” to add more platforms and click “Save Changes” to apply.
- Once saved, the social media icons appear in two places: in the footer section at the bottom of every page and in the “Connect With Us” panel on the Contact page, each icon linking directly to the entered URL when clicked.

- **UI Screenshot:** `movieshowbooking-system-dash16.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash16.webp))

##### Custom Pages

- This section allows you to create standalone pages, such as Privacy Policy or Terms & Conditions. Click the “Create” button to create a new page. Enter the Name (internal reference), Title (the heading shown on the page), URL Slug (the web address for the page, e.g., ‘privacy-policy’; only lowercase letters and hyphens allowed) and write the page Contents using the editor.
- Toggle “Enable Page Footer” to show or hide the footer on that page. The list displays the Name, Title, Slug, Footer status, and an Edit option for each page.
- Once created, the page becomes accessible via its URL Slug and its link appears in the Useful Links section in the footer (e.g., Privacy Policy, Terms & Conditions), which users can click to read the full page.

- **UI Screenshot:** `movieshowbooking-system-dash17.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash17.webp))

- **UI Screenshot:** `movieshowbooking-system-dash18.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash18.webp))

##### Movie Section

- This section controls the content shown on the Movies listing page. Enter the Sub Title (the main heading shown on the page, e.g., “Discover Your Next Movie Experience”) and add Important Information items by clicking ” Add Information.” For each item, select an Icon and write the Information text. Click “Save Changes” to apply.
- Once saved, the Sub Title appears as the main heading on the Movies listing page, and the Important Information items (shown after booking on the booking confirmation page of the website) appear as informational tip cards with icons visible to users when browsing movies.

- **UI Screenshot:** `movieshowbooking-system-dash19.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash19.webp))

- **UI Screenshot:** `movieshowbooking-system-dash20.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash20.webp))

- **UI Screenshot:** `movieshowbooking-system-dash21.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash21.webp))

##### Foods

- This section manages the food and beverage items available for users to add during online booking. Click the “Create” button to create a new item. Enter the Name (e.g., Popcorn, Nachos), upload an Image by clicking “Browse,” and enter the Price.The list page displays the Image, Name, Price, and Action columns with Edit and Delete options for each item.
- Once saved, the food items appear on the Seat Selection page under the Food & Beverages section in the Booking Summary panel, where users can add their preferred items before proceeding to payment. The selected food items and their prices are then reflected in the total amount and the Payment page.

- **UI Screenshot:** `movieshowbooking-system-dash22.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash22.webp))

- **UI Screenshot:** `movieshowbooking-system-dash23.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash23.webp))

##### Tax

- This section sets the tax applied to every booking. Enter the Tax Name (e.g., GST) and the Tax Rate as a percentage (e.g., 10). Click ” Add Tax” to add more tax entries if needed, then click “Save Changes” to apply.
- Once saved, the tax is automatically calculated and displayed on the Payment page as a separate line in the Booking Summary (e.g., GST 10% — $160.00), and the final total shown to the user includes the tax amount added on top of the subtotal.

- **UI Screenshot:** `movieshowbooking-system-dash24.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash24.webp))

- **UI Screenshot:** `movieshowbooking-system-dash25.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash25.webp))

#### Manage Movies

- To add a new movie, click the “Create” button and fill in the form. Enter the movie Name, select the Movie Type from the dropdown (comes from the System Setup → Movie Types), enter the Rating Text, Language, and Duration (in hours and minutes format, e.g., 2.20). Select the Release Date using the date picker.
- Upload a Movie Image (the poster displayed on movie listing cards), a Movie Detail Image (the background image displayed on the movie detail page), and Movie Images (multiple gallery photos for the movie). Enter the Short Description (a brief one-line summary of the movie) and write the full Synopsis using the content editor. Click “Create” to save the movie.
- The list page displays the table of the movie poster, Image, Name, Duration, Language, Certificate, Release Date, and Action columns.
- Available actions are View (to see full movie details), Edit to modify the movie data, and Delete to remove it.

- **UI Screenshot:** `movieshowbooking-system-dash26.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash26.webp))

- When you click the view button, you’ll get to see the full Movie Details page displaying a complete summary of the saved movie. The Basic Information section shows the Duration, Language, and Rating. The Additional Details section shows the Release Date, Movie Type tags, Short Description, and full Synopsis. On the right side, the Movie Image is displayed along with the Additional Images gallery showing all uploaded movie photos with navigation arrows to browse through them.

- **UI Screenshot:** `movieshowbooking-system-dash27.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash27.webp))

- Once a movie is created, the Movie Image and name appear as a movie card on the Homepage under Now Showing or Coming Soon, and on the Movies Listing page with genre tags and showtimes. The Movie Detail Image appears as the background banner on the Movie Detail page.

- **UI Screenshot:** `movieshowbooking-system-dash28.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash28.webp))

- **UI Screenshot:** `movieshowbooking-system-dash29.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash29.webp))

- The Language, Duration, Movie Type, Rating Text, and Release Date appear as detail labels on the Movie Detail page. The Short Description appears as the brief tagline under the movie title, the Synopsis appears under the Synopsis section, and the Movie Images appear in the Movie Gallery section.

- **UI Screenshot:** `movieshowbooking-system-dash30.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash30.webp))

#### Manage Movie Shows

- To add a new movie show, click the “Create” button and fill in the form. Select the Movie from the dropdown (comes from the Manage Movies section). Under the Show Schedule section, click the “Create” button to add a schedule entry.
- Select the Screen from the dropdown (fetched from System Setup → Movie Screens) and choose the Date using the date picker. Once the screen and date are selected, the Available Time Slots will automatically appear based on the movie’s duration. These time slots are generated according to the movie duration and calculated using the start and end times defined in the Service Hours under System Setup (e.g., 09:00 AM – 11:15 AM, 11:15 AM – 01:30 PM, 01:30 PM – 03:45 PM).
- Note: If a day is marked as Closed in the Service Hours section (System Setup → Service Hours), no time slots will be generated for that day, and the show cannot be scheduled on that date.
- Multiple schedule entries can be added for the same movie by clicking the “Create” button again to add another screen and date combination. Click “Save” to save the movie show. You cannot create a show for the same screen on the same date at the same show time.

- **UI Screenshot:** `movieshowbooking-system-dash31.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash31.webp))

- The list page displays a table with the Movie name and Actions columns. You can search for a specific movie show using the search bar at the top.
- Available actions are View (to see the full movie show details), Edit to modify the show data, and Delete to remove it.

- **UI Screenshot:** `movieshowbooking-system-dash32.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash32.webp))

- When you click the View button, you’ll get to see the full Movie Show Details page, which displays a complete summary of the scheduled show. The page shows the movie name at the top, followed by the Show Schedule section. Each schedule entry displays the Screen name, Show Date, and all configured Show Time Slots for that screen and date. Multiple screens and dates can be scheduled for the same movie and are all displayed as separate cards.
- Each schedule card also has a View Seating Layout button that opens a pop-up showing the full seat map for that screen, including all sections with their pricing (e.g., $500.00 Premium, $300.00 Regular) and the current availability of each seat. The “View Seating Layout” button will only appear if a seating layout has been added for that particular screen.

- **UI Screenshot:** `movieshowbooking-system-dash33.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash33.webp))

- **UI Screenshot:** `movieshowbooking-system-dash34.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash34.webp))

- Once a movie show is created, the scheduled dates appear on the Movie Detail page under the Showtimes section, where users can select a date, choose a screen, and pick a time slot. The available time slots then lead users to the Seat Selection page to complete their booking.

- **UI Screenshot:** `movieshowbooking-system-dash35.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash35.webp))

#### Manage Bookings

- To create a new booking, click the “Create” button on the manage booking page. The booking process is divided into 3 steps shown at the top of the page, like Select Movie & Show, Select Seats, and Customer Details.
- In Step 1 (Select Movie & Show), select the Movie from the dropdown (comes from the Manage Movies section). Once a movie is selected, all available show dates and time slots are displayed grouped by date, with each time slot showing the screen name (e.g., 09:00 Screen 1, 11:15 Screen 2). Click on a time slot to select it, then click “Next” to proceed.

- **UI Screenshot:** `movieshowbooking-system-dash36.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash36.webp))

- In Step 2 (Select Seats), the full seating layout of the selected screen is displayed, showing all sections with their pricing (e.g., $700.00 Platinum, $250.00 Economy). Click on any available seat to select it selected seats are highlighted in green. The Selected Seats and Total Amount are shown at the bottom of the page. Click “Next” to proceed.

- **UI Screenshot:** `movieshowbooking-system-dash37.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash37.webp))

- In Step 3 (Customer Details), enter the Customer Name, Email, Phone number, and set the Booking Status (e.g., Pending, Confirmed or Cancelled). A Booking Summary is displayed at the bottom showing the Movie, Screen, Date, Time, selected Seats, Total Seats, Subtotal, Tax, and the final Total amount. Click “Confirm Booking” to complete the booking.

- **UI Screenshot:** `movieshowbooking-system-dash38.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash38.webp))

- The list page displays a table with Booking ID, Customer, Movie, Date, Amount, Booking Status, Payment, Payment Method, and Actions columns. You can search for a specific booking using the search bar. Click the Filters button to filter by selecting Booking Status or Payment Status from the respective dropdown, then click “Apply” to filter the data or “Clear” to reset it.
- In the Action column, set the payment method to “Offline” to record an offline payment, View to see the full booking details, Edit to modify the booking details, and Delete to remove booking data. For bookings that are already paid, only the View icon is available.
- When you click the Payment action, a form will appear pre-filled with the Booking ID, Payment Amount, Total Seats, and Customer Name. Enter the Payment Date, Reference Number, select the Bank Account from the dropdown, and add an optional Description. Click “Add Payment” to confirm. Note that once a payment is added, the booking cannot be edited or deleted.

- **UI Screenshot:** `movieshowbooking-system-dash39.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash39.webp))

#### Manage Payments

- This section displays all offline payments recorded against bookings. Payments are created from the Manage Bookings section by clicking the Payment on any booking with a Pending payment status.
- The list page displays a table with Booking ID, Customer Name, Total Seats, Payment Amount, Payment Date, and Actions columns. You can search for a specific payment using the search bar at the top.
- The available actions are Mark as Paid, View, and Delete. When you click Mark as Paid, the payment status changes from Pending to Paid, and the corresponding booking status also changes from Pending to Confirmed. The View button is used to view the payment details, while the Delete button is used to remove the record. The Delete button is only visible when the payment status is Pending.

- **UI Screenshot:** `movieshowbooking-system-dash40.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash40.webp))

#### Manage Food Orders

- To create a new food order, click the “Create” button and fill in the form. Select the Booking from the dropdown (comes from the Manage Bookings section) and select the Bank Account from the dropdown.
- Under Food Items, select the Food item from the dropdown (comes from System Setup → Foods), enter the Quantity, and the Price and Total Price will be calculated automatically. Click “Add Item” to add more food items to the same order. The Total Amount is displayed at the bottom. Click “Create” to save the food order.

- **UI Screenshot:** `movieshowbooking-system-dash41.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash41.webp))

- The list page displays a table with Booking ID, Customer, Customer Phone, Total Amount, Order Date, Payment, and Actions columns. You can search for a specific food order using the search bar by entering the Booking ID or customer name.
- In the action column, you can use the Clear Payment to mark the payment as paid (clicking; opens a confirmation popup: “Are you sure you want to mark this payment as paid?” Select Confirm to proceed or Cancel to return.)
- For orders marked as Paid, only the View button is visible. If the payment status is Unpaid, the View, Edit, and Delete buttons are available. The View button displays the order details, Edit allows you to modify the order information, and Delete permanently removes the order from the system. The Delete button is only visible when the payment status is Pending.

- **UI Screenshot:** `movieshowbooking-system-dash42.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash42.webp))

- **UI Screenshot:** `movieshowbooking-system-dash43.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash43.webp))

#### Manage Movie Casts

- To add a new movie cast, click the ”Create” button and fill in the form. Enter the Cast Name, select the Movie from the dropdown (comes from the Manage Movies section), select the Cast Type from the dropdown (comes from System Setup → Cast Types), and upload a Profile Image by clicking “Browse.”
- The list page displays a table with Profile Image, Movie Title, Cast Type, Cast Name, and Actions columns. You can search for a specific cast using the search bar. Click the Filters button to filter by Movie or Cast Type from the dropdown, then click “Apply” to filter the data or “Clear” to reset it.
- Available actions are Edit to modify the cast data and Delete to remove it.
- Once a movie cast is created, the cast member’s Profile Image, Cast Name, and Cast Type appear on the Movie Detail page under the Cast section.

- **UI Screenshot:** `movieshowbooking-system-dash44.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash44.webp))

#### Manage Reviews

- This section displays all reviews submitted by users for movies. Reviews are created from the Movie Detail page on the website, where users can click the “Write a Review” button and submit their rating and feedback.
- The list page displays a table with Name, Email, Rating (shown as star icons), Movie, Date, and Actions columns. You can search for a specific review using the search bar. The list view can also be toggled between list view and grid view using the view toggle buttons.
- Available actions are View (to see the full review details) and Delete (to remove the review). This section depends on the Manage Movies section, as reviews are always linked to a specific movie.
- Once a review is submitted by a user on the frontend, it appears on the Movie Detail page under the Reviews & Ratings section, displaying the reviewer’s name, star rating, and written feedback for other users to see.

- **UI Screenshot:** `movieshowbooking-system-dash45.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash45.webp))

- **UI Screenshot:** `movieshowbooking-system-dash46.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash46.webp))

#### Manage Contacts

- This section displays all messages submitted by users through the Contact Us page on the website. Contacts are created from the Contact Us page on the frontend where users fill in the “Send Us a Message” form with their name, email, phone, subject, and message. No new contact can be created directly from this page.
- The list page displays a table with Name, Email, Phone, Subject, Date, and Actions columns. You can search for a specific contact using the search bar. Click the Filters button to filter by Email or Subject, then click “Apply” to filter the data or “Clear” to reset it.
- Available actions are View (to read the full message details) and Delete (to remove the contact entry).
- Once a user submits the contact form on the Contact Us page of the website, their message is recorded here in the backend for the admin to review and follow up accordingly.

- **UI Screenshot:** `movieshowbooking-system-dash47.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash47.webp))

- **UI Screenshot:** `movieshowbooking-system-dash48.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash48.webp))

#### Manage Subscribers

- This section displays all users who have subscribed to the website’s newsletter. Subscribers are added from the Homepage and the Contact Us page on the frontend, where users enter their email address and click the “Subscribe” button.
- The list page displays a table with Email and Subscribed At columns. You can search for a specific subscriber using the search bar.
- The only available action is Delete, to remove a subscriber from the list.
- Once a user subscribes on the frontend, their email is recorded here in the backend, giving the admin a complete list of subscribed users for newsletter or promotional communication purposes.

- **UI Screenshot:** `movieshowbooking-system-dash49.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash49.webp))

- **UI Screenshot:** `movieshowbooking-system-dash50.webp` — Movie Show Booking System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash50.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (50 screenshots)

> [!TIP]
> **Visual UX Review:** Across 14 product images and 50 documentation screenshots, the Cinema module features a standout split-screen Seating Layout Builder (configuration form left, live Prepare Seats grid right), a step-indicator 3-step booking flow, and rich media Movie Detail pages with cast badges, photo galleries, and star reviews. Admin operations rely on clean tabular registers with confirmation modals for payment clearance and contextual state-gated actions.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Movie Show Booking Dashboard | `movieshowbooking-system-dash1.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash1.webp) |
| 2 | Movie Types | `movieshowbooking-system-dash2.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash2.webp) |
| 3 | Movie Types | `movieshowbooking-system-dash3.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash3.webp) |
| 4 | Cast Types | `movieshowbooking-system-dash4.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash4.webp) |
| 5 | Cast Types | `movieshowbooking-system-dash5.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash5.webp) |
| 6 | Movie Screens | `movieshowbooking-system-dash6.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash6.webp) |
| 7 | Movie Screens | `movieshowbooking-system-dash7.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash7.webp) |
| 8 | Site Settings | `movieshowbooking-system-dash8.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash8.webp) |
| 9 | Site Settings | `movieshowbooking-system-dash9.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash9.webp) |
| 10 | About Section | `movieshowbooking-system-dash10.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash10.webp) |
| 11 | About Section | `movieshowbooking-system-dash11.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash11.webp) |
| 12 | Contact Us | `movieshowbooking-system-dash12.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash12.webp) |
| 13 | Contact Us | `movieshowbooking-system-dash13.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash13.webp) |
| 14 | Contact Us | `movieshowbooking-system-dash14.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash14.webp) |
| 15 | Service Hours | `movieshowbooking-system-dash15.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash15.webp) |
| 16 | Social Links | `movieshowbooking-system-dash16.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash16.webp) |
| 17 | Custom Pages | `movieshowbooking-system-dash17.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash17.webp) |
| 18 | Custom Pages | `movieshowbooking-system-dash18.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash18.webp) |
| 19 | Movie Section | `movieshowbooking-system-dash19.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash19.webp) |
| 20 | Movie Section | `movieshowbooking-system-dash20.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash20.webp) |
| 21 | Movie Section | `movieshowbooking-system-dash21.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash21.webp) |
| 22 | Foods | `movieshowbooking-system-dash22.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash22.webp) |
| 23 | Foods | `movieshowbooking-system-dash23.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash23.webp) |
| 24 | Tax | `movieshowbooking-system-dash24.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash24.webp) |
| 25 | Tax | `movieshowbooking-system-dash25.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash25.webp) |
| 26 | Manage Movies | `movieshowbooking-system-dash26.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash26.webp) |
| 27 | Manage Movies | `movieshowbooking-system-dash27.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash27.webp) |
| 28 | Manage Movies | `movieshowbooking-system-dash28.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash28.webp) |
| 29 | Manage Movies | `movieshowbooking-system-dash29.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash29.webp) |
| 30 | Manage Movies | `movieshowbooking-system-dash30.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash30.webp) |
| 31 | Manage Movie Shows | `movieshowbooking-system-dash31.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash31.webp) |
| 32 | Manage Movie Shows | `movieshowbooking-system-dash32.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash32.webp) |
| 33 | Manage Movie Shows | `movieshowbooking-system-dash33.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash33.webp) |
| 34 | Manage Movie Shows | `movieshowbooking-system-dash34.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash34.webp) |
| 35 | Manage Movie Shows | `movieshowbooking-system-dash35.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash35.webp) |
| 36 | Manage Bookings | `movieshowbooking-system-dash36.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash36.webp) |
| 37 | Manage Bookings | `movieshowbooking-system-dash37.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash37.webp) |
| 38 | Manage Bookings | `movieshowbooking-system-dash38.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash38.webp) |
| 39 | Manage Bookings | `movieshowbooking-system-dash39.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash39.webp) |
| 40 | Manage Payments | `movieshowbooking-system-dash40.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash40.webp) |
| 41 | Manage Food Orders | `movieshowbooking-system-dash41.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash41.webp) |
| 42 | Manage Food Orders | `movieshowbooking-system-dash42.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash42.webp) |
| 43 | Manage Food Orders | `movieshowbooking-system-dash43.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash43.webp) |
| 44 | Manage Movie Casts | `movieshowbooking-system-dash44.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash44.webp) |
| 45 | Manage Reviews | `movieshowbooking-system-dash45.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash45.webp) |
| 46 | Manage Reviews | `movieshowbooking-system-dash46.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash46.webp) |
| 47 | Manage Contacts | `movieshowbooking-system-dash47.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash47.webp) |
| 48 | Manage Contacts | `movieshowbooking-system-dash48.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash48.webp) |
| 49 | Manage Subscribers | `movieshowbooking-system-dash49.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash49.webp) |
| 50 | Manage Subscribers | `movieshowbooking-system-dash50.webp` | Movie Show Booking System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/movieshowbooking-system-dash/movieshowbooking-system-dash50.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 13 March 2024 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.2** (March 19th 2026) [Updated]: Add-on : Movie Show Booking System Center Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : Movie Show Booking System Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Temporary Seat-Lock Countdown Timer & Concurrency Guard

Popular premieres create high seat-selection contention. Implement a distributed 5-to-8-minute temporary seat hold (TTL lock) as soon as a patron selects seats in Step 2, broadcasting seat status updates in real time so two customers never double-book or reach checkout for already-sold seats.

### 6.2 [Workflow & Automation] QR E-Ticket Gate Scanning & Concession Kitchen Display Dispatch

Bookings currently output a Booking ID without gate admission validation or snack-counter prep routing. Generate scannable QR e-tickets validated via a mobile usher scanner (marking tickets Redeemed to prevent passback) and push paid Food Orders directly to a concession KDS queue timed to showtime or intermission.

### 6.3 [UX & UI] Aisles, Wheelchair Accessible Spaces & Cleanup Buffer Intervals

Extend the Seating Layout Builder to support blank aisle gaps, wheelchair/companion seat icons, and broken-seat blocks; likewise add a configurable auditorium cleaning buffer (e.g., 20-30 minutes) between auto-generated showtime slots in Manage Movie Shows.

### 6.4 [Security & Compliance] Age-Certificate Prompting, Cancellation Policies & Review Moderation

Movies store Certificate ratings and user reviews publish directly to the Movie Detail page without moderation. Enforce age-confirmation checkboxes for restricted certificates during checkout, add configurable pre-showtime refund cutoff rules, and put Manage Reviews behind an Approve/Reject queue.

### 6.5 [Master HRMS Integration] Showtime-Driven Usher, Projectionist & Box-Office Shift Rostering

Link daily scheduled Movie Shows and anticipated seat occupancy directly to Master HRMS shift scheduling so multiplex managers automatically staff peak evening/weekend box-office, usher, and concession shifts while reconciling clerk cash drawers per shift.
