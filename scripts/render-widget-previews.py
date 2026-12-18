"""Generate the older Android widget picker's static (non-personal) preview cards."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent / 'android/app/src/main/res/drawable-nodpi'
root.mkdir(exist_ok=True)
font_path = Path('/usr/share/fonts/truetype/noto')
family = lambda style, size: ImageFont.truetype(str(font_path / f'NotoSans-{style}.ttf'), size)
for name, width, title, content, action in [
    ('tip', 675, 'Cpp Lab · Daily tip', 'Use const when a value\nshould not change.', 'Practice now'),
    ('progress', 675, 'Cpp Lab · Progress', '7% complete\n8 programs run', ''),
]:
    height = 255
    image = Image.new('RGBA', (width, height))
    d = ImageDraw.Draw(image)
    d.rounded_rectangle((0,0,width-1,height-1), radius=33, fill='#28231f', outline='#493d34', width=2)
    d.text((33,40), title, fill='#ff9b66', font=family('SemiBold',28))
    d.multiline_text((33,89), content, fill='#faf7f2', font=family('Regular',32), spacing=5)
    if action:
        d.text((33,183), action, fill='#ff9b66', font=family('SemiBold',24))
    image.save(root / f'cpp_lab_widget_preview_{name}.png', optimize=True)
