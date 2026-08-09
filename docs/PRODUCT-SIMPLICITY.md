# Product Simplicity Principle

NeoStore must never expose backend complexity directly to users.

The existence of a backend capability does not justify creating a new menu item, button, field, page, or configuration screen.

Every capability must first be translated into a clear user workflow.

Prefer:

- contextual actions
- progressive disclosure
- inheritance
- sensible defaults
- automation
- grouped settings
- contextual configuration

over:

- excessive menus
- excessive forms
- duplicated settings
- unnecessary steps
- technical terminology

The UI must make a complex platform feel simple.

The complexity belongs inside the architecture, not in the user's face.

## Navigation rule

Incomplete (Coming Soon) surfaces stay **out of primary navigation**. Routes may remain for deep links until the workflow is real.

When two screens configure the same outcome, keep one entry point and nest the rest.
