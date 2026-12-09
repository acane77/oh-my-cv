# Oh My CV!

Microsoft Word and LaTeX are too overkill for a resume.

So, why not write it in Markdown?

Have fun: [ohmycv.app](https://ohmycv.app/)


&nbsp;

## Visual Studio Code

![VS Code plugin](docs/images/image.png)

Oh My CV! is also available as a VS Code extension built from this repository.
Open a `.cv-json` file in the **Oh-My-CV** language mode or use **Oh My CV!: New
Resume** from the Command Palette. Open the paginated preview to the side from
the editor title. Website backups using `.cv-json` or the legacy `.json` format
are also supported. Rename legacy backups to `.cv-json` to open their preview.

Use Node.js 20 or later and pnpm 9.4.0 to build the extension.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm package:vscode
```

The packaging command builds the extension and writes
`extension/oh-my-cv-<version>.vsix`. To choose another location, run
`pnpm package:vscode --out ./dist/oh-my-cv.vsix`.

Install the generated `.vsix` from the VS Code Extensions menu using
**Install from VSIX…**. To debug locally, open the repository root in VS Code
after installing dependencies. Select **Debug Oh My CV! Extension** in
**Run and Debug** and press `F5`. VS Code builds the extension with source maps
and opens an Extension Development Host window.

See the [extension README](extension/README.md) for editing and export details.

&nbsp;

## Important Notice

- Highly recommend using **Chromium-based browsers**, e.g., [Chrome](https://www.google.com/chrome/) and [Microsoft Edge](https://www.microsoft.com/en-us/edge).
- **Backup your data**: Cloud backup is coming soon, but isn't available yet. For now, please regularly export and back up your data by clicking the `Save As` button.


&nbsp;

## Features

- Write your resume in Markdown and enjoy a real-time preview — it's smooth!
- Export to PDF in A4 and US Letter sizes
- Automatically paginate your resume like in Microsoft Word
- Customize page margins, theme colors, line heights, fonts, and more
- Pick any fonts from [Google Fonts](https://fonts.google.com/)
- Easily add icons using [Iconify](https://github.com/iconify/iconify) (search for icons on [Icônes](https://icones.js.org/))
- Tex support ([KaTeX](https://github.com/KaTeX/KaTeX))
- Add cross-references (ideal for academic CVs)
- Correct casing automatically (e.g., 'Github' to 'GitHub')
- Insert line breaks (`\\[10px]`) or start a new page (`\newpage`) just as you would in LaTeX
- Customize CSS
- Manage multiple resumes
- It works offline ([PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps))
- Your data in your hands:
  - All data is saved locally in your browser (see [here](https://localforage.github.io/localForage/) for details)
  - Hosted on [Github Pages](https://pages.github.com/) as an open-source static website, which doesn't (have the ability to) collect your data
  - No user tracking or ads
- Dark mode


&nbsp;

## Contribution

Contributions are welcome. Please read this [Contributing Guide](.github/CONTRIBUTING.md) before getting started. Thanks!


&nbsp;

## Credits

- [billryan/resume](https://github.com/billryan/resume)


&nbsp;

## License

[GPL-3.0](LICENSE)
