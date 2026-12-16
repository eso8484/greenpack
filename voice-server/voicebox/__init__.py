"""A small speech server for Green Pack Delight's voice ordering.

It answers the same four calls the store makes to Spitch (listen, translate,
speak, and the file list it cleans up after), so the store switches to it by
changing two environment variables. See ../README.md.

Keep this file free of imports: the self-test runs on a bare Python with the
standard library only.
"""
