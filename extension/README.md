# Oh My CV! for Visual Studio Code

Run **Oh My CV!: New Resume** from the Command Palette to create a `.cv-json`
file. `.cv-json` opens in the VS Code text editor in **Oh-My-CV** language mode.
Use **Oh My CV!: Open Preview to the Side** from the editor title or Command
Palette to see the paginated preview update as you type. Use VS Code's regular
save shortcut to save your file.

Open **Layout** in the preview to adjust paper size, theme color, fonts, font
size, both margins, paragraph spacing, and line spacing. The floating dock
writes changes into the open resume and uses them in the next export. Use
VS Code's save shortcut to keep the changes. Bundled fonts work out of the box.
Other font families need to be available in the preview and on the machine
running the PDF renderer.

New resumes use Markdown with optional YAML front matter. Add a `css: |` block
in the front matter to extend the default CSS, or set layout options such as
`paper` and `fontSize` under `styles`. The language highlights Markdown, YAML,
CSS blocks, cross-references, and LaTeX commands.

Existing Oh My CV! website backups still open as JSON in the same editor.
Rename a legacy `.json` backup to `.cv-json` to associate it with the extension.
Use the preview's resume selector for a backup containing multiple resumes.

**Export Markdown** saves the selected resume as `.md`.
**Export PDF** saves the paginated preview directly as `.pdf` using
WeasyPrint 70 or later. On macOS, install it with `brew install weasyprint`.
For a custom installation, set `ohmycv.weasyPrintPath` in your VS Code user
settings to the executable path.
**Export print-ready HTML** saves the same preview as an HTML file.

### code-server and containers

Install WeasyPrint inside the container that runs the extension. For a
Debian- or Ubuntu-based code-server image, add this to your Dockerfile and
return to the image's regular user after installing the packages.

```dockerfile
USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3-venv libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 fonts-dejavu-core \
    && python3 -m venv /opt/ohmycv-pdf \
    && /opt/ohmycv-pdf/bin/pip install --no-cache-dir 'weasyprint>=70,<71' brotli \
    && rm -rf /var/lib/apt/lists/*
ENV PATH="/opt/ohmycv-pdf/bin:${PATH}"
```

**Export PDF** saves the file to the location selected in code-server. Use
**Download** in the Explorer to retrieve it from the container.

The editor includes the project's bundled fonts and supports installed system
fonts by family name. External images and Iconify icons require network access.
