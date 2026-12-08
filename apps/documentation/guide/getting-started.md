# Create your first project and workflow

This guide creates a project and a Release workflow.

## Create a project

1. Start Pipelab. Navigation appears immediately; wait for the project data
   to load.
2. Pipelab starts with no projects. On first launch, the **Welcome to Pipelab**
   dialog asks you to name your first project; it stays open until you create
   one.
3. Leave **Show me a guided tour of the app** checked to be walked through
   your first workflow. A bar at the bottom of the window explains each step,
   and the control to use is highlighted while the rest of the app is dimmed
   and locked. After a short welcome, it explains what a project is and shows
   the sidebar. Most steps then continue once you do the action in the app:
   open **Workflows**, choose **New workflow**, complete the wizard, then see
   where the new workflow's game comes from and where it goes, and what
   **Ship** does. Close the bar and confirm to leave the tour. Replay it from **Help
   & Support → Take the guided tour**, or reset it in Settings.
4. Some pages have a hands-on walkthrough. A small blue dot sits on the page's
   main button (for example Add connection) and gives a faint, rare ping while the
   walkthrough is new to you; it never opens anything by itself. Hover it to see
   what it teaches, and click it to be walked through the real task. A quiet dot
   on the sidebar entry or workflow tab that leads to such a page tells you
   where to find them: **Connections** (add an account), **Builds** (recognize the build engine
   by its icon in the profile list and Build settings, add a build, then wire
   it to a destination), a workflow's
   **Configuration** (add a destination and choose its output), plus short
   orientation tours of the **Dashboard** and of a workflow's **Runs** once it
   has one. Once you have seen a walkthrough, or declined the guided tour, its dot disappears. You can also
   start a page's walkthrough from **Help & Support → Tour this page**.
   On the **Builds** tab, hover an orange status dot to see what needs attention.
   Destination settings can define default preparation hooks for all inheriting slots.
   To run shell commands around packaging or publishing, see the
   [release hooks guide](./release-workflows.md#release-hooks).
5. Create more projects from the project selector's **New project** button, and
   select the project before creating a workflow.

A project groups Release workflows. Project deletion is unavailable while the
project still contains workflows.

While the interface files download, the Pipelab logo and loading animation appear
using the last confirmed theme on this device. Navigation opens before the current
screen finishes loading. Fonts and screen data load independently, and dialogs
load when you open them. The editor uses inline spinners or skeletons when it
needs to show that data is still loading.

The editor can load sidebar page code while idle so the first switch is faster.
Each page loads its data when you open it.

Workflow tabs and the **New workflow** wizard share the provider catalog for
the current agent connection.

**Connections** uses the same searchable card list as **Workflows**. Search by
connection name or provider. To create a connection, use **Add connection** and
search for an integration. Expand a provider card to choose its connection type. Select a saved row or its **Edit** button to open the
connection settings. Both dialogs use the same fields for the selected connection
type. Use **Test connection** to check credentials before saving when the
provider supports testing. The row menu lets
you test a saved connection or delete it. Test results appear on the row for the current page visit.

## Create and run a workflow

Use the workflow tab bar to switch between **Configuration**, **Builds**, **Plan**,
**Runs**, and workflow settings. With keyboard focus on the tab bar, use the arrow
keys to move between tabs and Enter or Space to open one.

1. Choose **New workflow**. In **Name & description**, enter a workflow name
   and description.
2. In **Source & project path**, choose a source and its project file or
   folder. Source-specific file rules apply, including `.c3p` for Construct
   projects and `.zip` for ZIP sources.
3. Choose one or more destinations, check the **Review** step, then choose
   **Create workflow**. Pipelab applies build and output defaults when it can.
4. Complete any **Action required** item in the workflow's **Configuration**,
   **Builds**, or **Connections** section, then use **Artifacts** and **Runs**
   to inspect the workflow after shipping.

For the complete setup and execution flow, see the
[Release workflow guide](/guide/release-workflows).

If the agent is disconnected, use **Reconnect**. If a section fails to load,
use its **Retry** action and follow [troubleshooting](/guide/troubleshooting).
Navigation remains available while disconnected, but editing and running
workflows require an agent connection. Subscription checks do not block the
dashboard; controls that depend on your plan wait for that check to finish.
