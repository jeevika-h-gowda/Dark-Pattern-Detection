<h1 align="center">
  <img src="images/logo.png" width="100" align="middle" alt="Eye logo">
  &nbsp;Dark Pattern Detection
</h1>

<h3 align="center">A Microsoft Edge Browser Extension</h3>

---

**Dark patterns** are deceptive website designs that push users into choices they never meant to make.
They work against users while looking completely harmless, hiding inside the buttons, offers and checkboxes we trust every day.
One careless click can cost users money or lead to an unwanted purchase.
**Dark Pattern Detection extension** examines the page you are on and exposes these tricks as you browse.
It highlights what it finds, explains why and shows a risk score, so you can **decide before you click**.

## Contents

- [Features](#features)
- [Dark Pattern Categories](#dark-pattern-categories)
- [How It Works](#how-it-works)
- [Screenshots](#screenshots)
- [Browser Compatibility](#browser-compatibility)
- [Installation](#installation)
- [Libraries Used](#libraries-used)
- [License](#license)
- [About Dark Pattern Detection](#about-dark-pattern-detection)

## Features

1. **Live detection** on Amazon, BookMyShow and MakeMyTrip
2. **One-click scan** to check or rescan the current page
3. **Five categories** of dark patterns detected
4. **On-page highlighting** of suspicious elements in red
5. **Weighted risk score** shown as a percentage
6. **Clear explanations** of each detected indicator
7. **Scan history** stored in MongoDB Atlas
8. **Dashboard** to review past scans and risk levels

## Dark Pattern Categories

| Category | What it does | Example |
|---|---|---|
| Fake Urgency | Rushes you into buying | "Only 2 left!" |
| Pre-selected Options | Ticks extras for you | An add-on already selected |
| Confirm Shaming | Makes you feel bad for refusing | "No, I don't want to save money" |
| Hidden Costs | Reveals charges late | A fee added at payment |
| Disguised Advertisements | Makes ads look like content | A sponsored item posing as a result |

## How It Works

1. The content script reads the page text, HTML elements and CSS styling.
2. Rule-based DOM analysis checks them against five categories.
3. Each category carries a weight, and the total becomes the risk score.
4. Results appear in the popup and on the page.
5. Clicking Scan or Rescan sends the report through a Flask backend to MongoDB Atlas, for the dashboard.

## Screenshots
## Original working screenshots

### Extension Popup

<p align="center"><img src="images/popup.png" width="320" alt="Extension popup"></p>

### Dark Patterns Detected

**Pre-selected option (Amazon)**

![Pre-selected option](images/example-preselected.png)

**Urgency (Amazon)**

![Limited time deal](images/example-urgency.png)

**Hidden cost (BookMyShow)**

<p align="center"><img src="images/example-hidden-cost.png" width="500" alt="Convenience fee"></p>

**urgency  (MakeMyTrip)**

![Payment deadline](images/example-payment-deadline.png)

### Dashboard

![Dashboard](images/dashboard.png)

### MongoDB Atlas Database

![MongoDB Atlas](images/mongodb.png)

## Browser Compatibility

Built and tested on **Microsoft Edge**. It is a Manifest V3 extension, so it can also be loaded in **Google Chrome**.

## Installation

First download this repository (**Code → Download ZIP**) and extract it.

### Start the backend

Open a **terminal** in the project folder.

**Step 1:** Go to the backend folder (it is inside `frontend`):

```
cd frontend/backend
```

**Step 2:** Install the required packages:

```
pip install -r requirements.txt
```

**Step 3:** Inside the **backend** folder, create a file named `.env` and add your MongoDB Atlas connection string, using the variable name that `app.py` reads.

**Step 4:** Start the backend from the terminal:

```
python app.py
```

Keep this terminal open while using the extension.

### Microsoft Edge

1. Enter `edge://extensions` in a new tab, or click **Settings and more (...) → Extensions → Manage extensions**.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the `frontend/backend/extension` folder.
4. Optional: click the **Extensions** (puzzle) button and choose **Show in toolbar** (eye icon) to keep the icon visible.

### Google Chrome

1. Enter `chrome://extensions` in a new tab and turn on **Developer mode**.
2. Click **Load unpacked**, select the `frontend/backend/extension` folder, then pin the icon from the puzzle menu.

## Libraries Used

- **Flask**: backend API
- **PyMongo**: connection to MongoDB Atlas
- **Chrome Extension APIs**: supported by Microsoft Edge

The full list of Python packages is in `frontend/backend/requirements.txt`.

## License

This project is released under the [MIT License](LICENSE).

## About Dark Pattern Detection

Dark patterns are manipulative designs on a website that trick users. In India, the Central Consumer Protection Authority issued guidelines in 2023 to prevent and regulate them. Dark Pattern Detection brings that protection into the browser, turning hidden manipulation into something you can see and understand, for safer and more transparent browsing.
